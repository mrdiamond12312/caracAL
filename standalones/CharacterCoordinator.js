const child_process = require("node:child_process");
const account_info = require("../account_info");
const game_files = require("../game_files");
const express = require("express");
const fs_regular = require("node:fs");
const path = require("node:path");
const readline = require("node:readline");
const zlib = require("node:zlib");
const {
  LOCALSTORAGE_PATH,
  LOCALSTORAGE_ROTA_PATH,
  STAT_BEAT_INTERVAL,
} = require("../src/CONSTANTS");
const { log, console, ctype_to_clid } = require("../src/LogUtils");

const FileStoredKeyValues = require("../src/FileStoredKeyValues");
const LiveHistory = require("../src/LiveHistory");

//TODO check for invalid session
//TODO improve termination
//MAYBE improve linux service
//MAYBE exclude used versions

function partition(a, fun) {
  const ret = [[], []];
  for (let i = 0; i < a.length; i++)
    if (fun(a[i])) ret[0].push(a[i]);
    else ret[1].push(a[i]);
  return ret;
}

//note to self: how to promisify event emitter(once)
//const someAsyncFunction = util.promisify(myEmitter.once).bind(myEmitter);

function send_zipped(res, type, zipped) {
  res.set({ "Content-Encoding": "gzip", Vary: "Accept-Encoding" });
  res.type(type).send(zipped);
}

/** res.json, gzipped for whoever accepts it; level 1, as these are polled */
function send_json(req, res, body) {
  if (!req.acceptsEncodings("gzip")) return res.json(body);
  zlib.gzip(JSON.stringify(body), { level: 1 }, (err, zipped) =>
    err ? res.json(body) : send_zipped(res, "json", zipped),
  );
}

const zipped_files = new Map();
/** res.sendFile, gzipped once per version of the file and kept */
function send_file(req, res, file) {
  const plain = () =>
    res.sendFile(file, (err) => {
      if (err && !res.headersSent) res.sendStatus(404);
    });
  if (!req.acceptsEncodings("gzip")) return plain();
  fs_regular.stat(file, (err, stat) => {
    if (err) return plain();
    const hit = zipped_files.get(file);
    if (hit?.mtime === stat.mtimeMs)
      return send_zipped(res, path.extname(file), hit.zipped);
    fs_regular.readFile(file, (err, data) => {
      if (err) return plain();
      zlib.gzip(data, (err, zipped) => {
        if (err) return plain();
        zipped_files.set(file, { mtime: stat.mtimeMs, zipped });
        send_zipped(res, path.extname(file), zipped);
      });
    });
  });
}

function migrate_old_storage(path, localStorage) {
  let file_contents;
  try {
    file_contents = fs_regular.readFileSync(path, "utf8");
  } catch (err) {
    log.info(
      { type: "ls_migration_none", path },
      "localStorage migration unnecessary",
    );
    return;
  }
  if (file_contents.length > 0) {
    const json_object = JSON.parse(file_contents);
    for (let [key, value] of Object.entries(json_object)) {
      localStorage.set(key, value);
    }
    log.info(
      { type: "ls_migration", path, value: Object.keys(json_object).length },
      "localStorage migrated",
    );
  }
  fs_regular.unlinkSync(path);
  log.info({ type: "ls_migration_done", path }, "old localStorage deleted");
  return;
}

(async () => {
  const localStorage = new FileStoredKeyValues(
    LOCALSTORAGE_PATH,
    LOCALSTORAGE_ROTA_PATH,
  );

  //migrate from old library which stored everything in single file
  migrate_old_storage("./localStorage/storage.json", localStorage);

  const sessionStorage = new Map();
  localStorage.set("caracAL", "Yeah");
  sessionStorage.set("caracAL", "Yup");

  const version = await game_files.ensure_latest();

  const cfg = require("../config");
  if (cfg.cull_versions) {
    await game_files.cull_versions([version]);
  }
  const sess = process.env.AL_SESSION || cfg.session;
  const my_acc = await account_info(sess);
  const default_realm = my_acc.response.servers[0];

  const character_manage = cfg.characters;

  //TODO right now this server wont terminate.
  //this is fine atm because caracAL does not terminate when all chars stop.
  //when I change this in the future this might change as well.
  //latest stat beat of every running character, streamed to the live map
  const live_beats = {};
  //last pino lines of every character, shown in the live map's log feed
  const live_logs = {};
  const LIVE_LOG_LINES = 30;
  //recent hits and actions from every character, numbered so the page takes each one once
  let live_hits = [];
  let live_actions = [];
  let live_texts = [];
  let live_fx = [];
  let live_hit_seq = 0;
  //bumped on every new log line, so a push carries the logs only when they changed
  let live_logs_ver = 0;
  const LIVE_HIT_KEEP_MS = 1500;
  const LIVE_QUEUE_MAX_BYTES = 1024 * 1024;
  //gold, xp and dps over days, for the live map's graphs
  let live_history = null;
  try {
    let express_inst = null;
    const web_app = cfg.web_app || {};
    //old configs still name the panel by its bwi flags
    const live_map =
      web_app.enable_live_map ?? (web_app.enable_bwi || web_app.enable_minimap);
    if (live_map) {
      express_inst = express();
      express_inst.listen(cfg.web_app.port);
      const web_dist = __dirname + "/../web/dist";
      if (!fs_regular.existsSync(web_dist)) {
        console.warn("live map is not built, run: pnpm build-web");
      }
      express_inst.get(/^\/assets\/[^/]+\.(js|css)$/, (req, res) =>
        send_file(req, res, path.resolve(web_dist, "assets", path.basename(req.path))),
      );
      express_inst.use(express.static(web_dist));
      //the game's images, served from here so the page may read their pixels (adventure.land sends no CORS headers)
      const al_images = new Map();
      express_inst.use("/al/images", async (req, res) => {
        const file = "/images" + req.path;
        if (file.includes("..")) return res.sendStatus(400);
        try {
          let hit = al_images.get(file);
          if (!hit) {
            const upstream = await fetch("https://adventure.land" + file);
            if (!upstream.ok) return res.sendStatus(upstream.status);
            hit = {
              type: upstream.headers.get("content-type") || "application/octet-stream",
              body: Buffer.from(await upstream.arrayBuffer()),
            };
            al_images.set(file, hit);
          }
          res.set({ "Content-Type": hit.type, "Cache-Control": "public, max-age=86400" });
          res.send(hit.body);
        } catch (err) {
          res.sendStatus(502);
        }
      });
      express_inst.get("/data.js", (req, res) =>
        send_file(req, res, path.resolve(`./game_files/${version}/data.js`)),
      );
      express_inst.get("/live", (req, res) => {
        //one shared window: consecutive beats repeat most of each other
        //a beat is bigger than all of gzip's window, brotli's holds several: 4x smaller again, for less cpu
        //browsers only offer brotli over https
        const accepted = req.headers["accept-encoding"] || "";
        const encoding = ["br", "gzip"].find((x) => new RegExp(`\\b${x}\\b`).test(accepted));
        res.set({
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
          ...(encoding && { "Content-Encoding": encoding }),
        });
        res.flushHeaders();
        const { BROTLI_PARAM_QUALITY, BROTLI_PARAM_LGWIN } = zlib.constants;
        const out =
          encoding === "br"
            ? zlib.createBrotliCompress({
                params: { [BROTLI_PARAM_QUALITY]: 5, [BROTLI_PARAM_LGWIN]: 20 },
              })
            : encoding === "gzip"
              ? zlib.createGzip()
              : res;
        if (encoding) out.pipe(res);
        //each push carries only the events and logs this page has not seen yet
        let sent_seq = 0;
        let sent_logs_ver = -1;
        const push = setInterval(() => {
          //a viewer that is behind misses updates instead of queueing them in memory
          if (out.writableLength + res.writableLength > LIVE_QUEUE_MAX_BYTES) return;
          const fresh = (list) => list.filter((x) => x.seq > sent_seq);
          const msg = {
            beats: live_beats,
            hits: fresh(live_hits),
            actions: fresh(live_actions),
            texts: fresh(live_texts),
            fx: fresh(live_fx),
            //every enabled character, so the HUD lists them before they finish logging in
            roster: Object.entries(character_manage)
              .filter(([, block]) => block.enabled)
              .map(([name, block]) => ({ name, connected: !!block.connected })),
          };
          if (sent_logs_ver !== live_logs_ver) msg.logs = live_logs;
          sent_logs_ver = live_logs_ver;
          sent_seq = live_hit_seq;
          out.write(`data: ${JSON.stringify(msg)}\n\n`);
          //sends this push now instead of waiting for the compressor's buffer to fill
          if (encoding === "br") out.flush(zlib.constants.BROTLI_OPERATION_FLUSH);
          if (encoding === "gzip") out.flush(zlib.constants.Z_SYNC_FLUSH);
        }, STAT_BEAT_INTERVAL);
        req.on("close", () => {
          clearInterval(push);
          out.destroy();
        });
      });
      //everything the bot scripts stored: set() values, bankCache, published info:<name>
      live_history = new LiveHistory(
        LOCALSTORAGE_PATH.replace(/[^/\\]*$/, "live_history.jsonl"),
        () => live_beats,
      );
      express_inst.get("/history", (req, res) => {
        const range_ms = Math.min(Number(req.query.range) || 3600e3, 7 * 24 * 3600e3);
        send_json(req, res, live_history.query(range_ms));
      });
      express_inst.get("/storage", (req, res) => {
        const pick = (store) =>
          Object.fromEntries(
            [...store.entries()].filter(([key]) => key !== "caracAL"),
          );
        send_json(req, res, {
          local: pick(localStorage),
          session: pick(sessionStorage),
        });
      });
      //the tail of caracAL's own log file: every character and caracAL itself, as the cmd shows
      const log_file = (cfg.log_sinks || [])
        .flat()
        .find((arg) => typeof arg === "string" && arg.endsWith(".jsonl"));
      const LOG_TAIL_BYTES = 256 * 1024;
      express_inst.get("/log", (req, res) => {
        if (!log_file || !fs_regular.existsSync(log_file)) return res.json([]);
        const fd = fs_regular.openSync(log_file, "r");
        try {
          const size = fs_regular.fstatSync(fd).size;
          const start = Math.max(0, size - LOG_TAIL_BYTES);
          const buffer = Buffer.alloc(size - start);
          fs_regular.readSync(fd, buffer, 0, buffer.length, start);
          const lines = buffer.toString("utf8").split("\n");
          //a cut through the middle of the file leaves a partial first line
          if (start > 0) lines.shift();
          send_json(
            req,
            res,
            lines
              .filter((line) => line.trim())
              .slice(-500)
              .map((line) => {
                try {
                  const { pid, hostname, ...shown } = JSON.parse(line);
                  return shown;
                } catch (e) {
                  return { msg: line };
                }
              }),
          );
        } finally {
          fs_regular.closeSync(fd);
        }
      });
      log.info(
        { type: "live_map", port: cfg.web_app.port },
        `Live map on http://localhost:${cfg.web_app.port}`,
      );
    }
    if (cfg.web_app && cfg.web_app.expose_CODE) {
      if (!express_inst) {
        express_inst = express();
        express_inst.listen(cfg.web_app.port);
      }
      log.info(
        { type: "CODE_exposed", src_path: __dirname + "/../CODE" },
        "Serving CODE statically",
      );
      express_inst.use("/CODE", express.static(__dirname + "/../CODE"));
    }
    if (cfg.web_app && cfg.web_app.expose_TYPECODE && cfg.enable_TYPECODE) {
      if (!express_inst) {
        express_inst = express();
        express_inst.listen(cfg.web_app.port);
      }
      log.info(
        { type: "TYPECODE_exposed", src_path: __dirname + "/../TYPECODE.out" },
        "Serving TYPECODE statically",
      );
      express_inst.use(
        "/TYPECODE",
        express.static(__dirname + "/../TYPECODE.out"),
      );
    }
  } catch (e) {
    console.error(`failed to start web services.`, e);
    console.error(`no web services will be available`);
  }

  function safe_send(target, data) {
    if (target) {
      target.send(data, undefined, undefined, (e) => {
        //This can occur due to node closing ipc
        //before firing its close handlers
        if (e) {
          //console.error(`failed to send ipc`);
          //console.error(`target: `,target);
        }
      });
    }
  }

  //limits concurrent logins, the server kicks our loose sockets once more than 5 are open
  const LOGIN_TURN_TIMEOUT = 10000;
  const LOGIN_TURN_MAX_SLOTS = 5;
  const login_turn_slots = Math.min(
    Math.max(Math.floor(Number(cfg.login_turn_slots)) || 1, 1),
    LOGIN_TURN_MAX_SLOTS,
  );
  if (
    cfg.login_turn_slots !== undefined &&
    Number(cfg.login_turn_slots) !== login_turn_slots
  ) {
    console.warn(
      `login_turn_slots ${cfg.login_turn_slots} is not between 1 and ${LOGIN_TURN_MAX_SLOTS}`,
    );
  }
  //least time between two logins starting, only matters with more than one slot
  const login_turn_stagger_ms = Math.max(
    Number(cfg.login_turn_stagger_ms) || 0,
    0,
  );
  console.log(
    `up to ${login_turn_slots} characters log in at the same time` +
      (login_turn_stagger_ms > 0 ? `, ${login_turn_stagger_ms}ms apart` : ""),
  );
  const login_turn = {
    holders: [], //[{char_name, proc, granted_at, timer}]
    queue: [], //[{char_name, proc}]
    last_granted_at: 0,
    stagger_timer: null,
  };

  function login_turn_grant_next() {
    while (
      login_turn.holders.length < login_turn_slots &&
      login_turn.queue.length > 0
    ) {
      const wait =
        login_turn.last_granted_at + login_turn_stagger_ms - Date.now();
      if (wait > 0) {
        if (!login_turn.stagger_timer) {
          login_turn.stagger_timer = setTimeout(() => {
            login_turn.stagger_timer = null;
            login_turn_grant_next();
          }, wait);
        }
        return;
      }
      const holder = { ...login_turn.queue.shift(), granted_at: Date.now() };
      login_turn.last_granted_at = holder.granted_at;
      holder.timer = setTimeout(() => {
        const seconds = LOGIN_TURN_TIMEOUT / 1000;
        console.warn(
          `login turn of ${holder.char_name} timed out after ${seconds}s`,
        );
        login_turn_release(holder.proc, "timeout");
      }, LOGIN_TURN_TIMEOUT);
      login_turn.holders.push(holder);
      const waiting = login_turn.queue.map((x) => x.char_name);
      console.log(
        `login turn granted to ${holder.char_name}` +
          ` (${login_turn.holders.length}/${login_turn_slots} logging in` +
          (waiting.length > 0 ? `, waiting: ${waiting.join(", ")})` : ")"),
      );
      safe_send(holder.proc, { type: "login_turn_grant" });
    }
  }

  function login_turn_request(char_name, proc) {
    const known = (x) => x.proc === proc;
    if (login_turn.holders.some(known) || login_turn.queue.some(known)) return;
    login_turn.queue.push({ char_name, proc });
    login_turn_grant_next();
  }

  function login_turn_release(proc, reason) {
    const holder = login_turn.holders.find((x) => x.proc === proc);
    if (!holder) return;
    clearTimeout(holder.timer);
    login_turn.holders = login_turn.holders.filter((x) => x !== holder);
    const held_for = ((Date.now() - holder.granted_at) / 1000).toFixed(1);
    console.log(
      `login turn released by ${holder.char_name} after ${held_for}s (${reason})`,
    );
    login_turn_grant_next();
  }

  function login_turn_dequeue(proc) {
    login_turn.queue = login_turn.queue.filter((x) => x.proc !== proc);
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
  //attempts to softkill child processes
  //by sending an ipc if the client is connected and giving some timeout
  //why not actual SIGTERM? cause windows cant even
  async function softkill_block(char_block) {
    const proc = char_block.instance;
    char_block.instance = null;
    if (proc) {
      login_turn_dequeue(proc);
      if (char_block.connected) {
        console.log("telling client to self-terminate");
        safe_send(proc, {
          type: "closing_client",
        });
        const ended_graceful = await Promise.race([
          sleep(500),
          new Promise((resolve) => {
            proc.on("exit", function () {
              console.log("Client terminated gracefully");
              resolve(true);
            });
          }),
        ]);
        if (ended_graceful) {
          return;
        }
      }
      console.log("Hard-terminating client");
      proc.kill("SIGKILL");
    }
  }

  function update_siblings_and_acc(info) {
    const sib_names = Object.keys(character_manage)
      .filter((x) => character_manage[x].connected)
      .sort();

    sib_names.forEach((char) => {
      safe_send(character_manage[char].instance, {
        type: "siblings_and_acc",
        account: info,
        siblings: sib_names,
      });
    });
  }

  function start_char(char_name) {
    const char_block = character_manage[char_name];
    let realm = my_acc.resolve_realm(char_block.realm);
    if (!realm) {
      console.warn(
        `could not find realm ${char_block.realm},`,
        `falling back to realm ${default_realm.key}`,
      );
      char_block.realm = default_realm.key;
      realm = default_realm;
    }
    const char = my_acc.resolve_char(char_name);
    //class is char.type
    if (!char) {
      console.error(
        `could not resolve character ${char_name}`,
        `this character will not be started`,
      );
      console.error(
        "are you sure you own this character and have not deleted it?",
      );
      char_block.enabled = false;
      return;
    }
    const g_version = char_block.version || version;
    console.log(
      `starting ${char_name} running version ${g_version} in ${char_block.realm}`,
    );
    const args = {
      version: g_version,
      realm_address: realm.address,
      realm_path: realm.path,
      realm_port: undefined,
      sess: sess,
      cid: char.id,
      script_file: char_block.script,
      early_login: !!cfg.early_login,
      cname: char_name,
      clid: ctype_to_clid[char.type] || -1,
    };
    if (cfg.enable_TYPECODE) {
      args.typescript_file = char_block.typescript;
    }

    const result = child_process.fork("./src/CharacterThread.js", [], {
      stdio: ["ignore", "pipe", "pipe", "ipc"],
    });

    result.stdout.pipe(process.stdout);
    result.stderr.pipe(process.stderr);
    readline.createInterface({ input: result.stdout }).on("line", (line) => {
      let entry;
      try {
        entry = JSON.parse(line);
      } catch (e) {
        return;
      }
      const lines = (live_logs[char_name] = live_logs[char_name] || []);
      //the whole pino entry, so the page can print it the way LogPrinter does
      const { pid, hostname, ...shown } = entry;
      lines.push(shown);
      lines.splice(0, lines.length - LIVE_LOG_LINES);
      live_logs_ver++;
    });
    char_block.instance = result;
    result.on("exit", () => {
      delete live_beats[char_name];
      login_turn_dequeue(result);
      login_turn_release(result, "exited");
      char_block.connected = false;
      char_block.instance = null;
      if (char_block.enabled) {
        start_char(char_name);
      }
    });
    result.on("message", (m) => {
      switch (m.type) {
        case "process_ready":
          safe_send(result, {
            type: "process_args",
            arguments: args,
          });
          break;
        case "initialized":
          break;
        case "stat_beat": {
          const now = Date.now();
          const stamp = (list, fresh) =>
            list
              .filter((x) => now - x.at < LIVE_HIT_KEEP_MS)
              .concat(
                (fresh || []).map((x) => ({ ...x, seq: ++live_hit_seq, at: now, by: char_name })),
              );
          live_hits = stamp(live_hits, m.hits);
          live_actions = stamp(live_actions, m.actions);
          live_texts = stamp(live_texts, m.texts);
          live_fx = stamp(live_fx, m.fx);
          delete m.actions;
          delete m.texts;
          delete m.fx;
          if (live_history) live_history.add_hits(char_name, m.hits || []);
          delete m.hits;
          live_beats[char_name] = m;
          break;
        }
        case "login_turn_request":
          login_turn_request(char_name, result);
          break;
        case "login_turn_release":
          login_turn_release(result, "released");
          break;
        case "connected":
          login_turn_release(result, "connected");
          char_block.connected = true;
          update_siblings_and_acc(my_acc.response);
          break;
        case "deploy":
          //check for existing charblock, adjust parameters and kill it
          //or not find any, make a new one and start it
          const new_char_name = m.character || char_name;
          const candidate = character_manage[new_char_name] || {};
          character_manage[new_char_name] = candidate;
          candidate.enabled = true;
          candidate.realm = m.realm || char_block.realm;
          if (char_block.typescript && char_block.typescript.length > 0) {
            candidate.typescript = m.script || char_block.typescript;
          } else {
            candidate.script = m.script || char_block.script;
            candidate.typescript = null;
          }
          candidate.script = m.script || char_block.script;
          candidate.version = m.version || char_block.version;
          if (candidate.instance) {
            softkill_block(candidate);
            candidate.connected = false; //TODO i need to refractor lifecycle management
          } else {
            candidate.connected = false;
            start_char(new_char_name);
          }
          break;
        case "shutdown":
          if (m.character) {
            const candidate = character_manage[m.character] || {};

            console.log(
              `shutdown requested for ${m.character} from ${char_name}`,
            );
            candidate.enabled = false;
            softkill_block(candidate);
          } else {
            console.log("shutdown requested from " + char_name);
            char_block.enabled = false;
            softkill_block(char_block);
          }
          break;
        case "cm":
          let recipients = m.to;
          if (!Array.isArray(recipients)) {
            recipients = [recipients];
          }
          const [locs, globs] = partition(
            recipients,
            (x) => character_manage[x] && character_manage[x].connected,
          );
          if (globs.length > 0) {
            safe_send(char_block.instance, {
              type: "send_cm",
              to: globs,
              data: m.data,
            });
          }
          locs.forEach((blk) => {
            safe_send(character_manage[blk].instance, {
              type: "receive_cm",
              name: char_name,
              data: m.data,
            });
          });
          break;
        //localStorage and sessionStorage related
        case "stor":
          const trg_store = m.ident == "ls" ? localStorage : sessionStorage;
          switch (m.op) {
            case "set":
              for (let key in m.data) {
                trg_store.set(key, m.data[key]);
              }
              break;
            case "del":
              for (let key of m.data) {
                trg_store.delete(key);
              }
              break;
            case "clear":
              for (let [key, value] of trg_store.entries()) {
                trg_store.delete(key);
              }
              break;
            case "init":
              const catchup_data = {};
              for (let [key, value] of trg_store.entries()) {
                catchup_data[key] = value;
              }
              safe_send(char_block.instance, {
                type: "stor",
                op: "set",
                ident: m.ident,
                data: catchup_data,
              });
              break;
            default:
              break;
          }
          if (m.op != "init") {
            //forward to other running processes
            Object.values(character_manage)
              .filter((x) => x.instance)
              .forEach((block) => {
                safe_send(block.instance, m);
              });
          }
          break;
        default:
          break;
      }
    });
    return result;
  }
  //TODO beta new logic for #5
  //i need to implement decent lifecycle-handling
  let shutting_down = false;
  ["SIGINT", "SIGTERM", "SIGQUIT"].forEach((signal) =>
    process.on(signal, async () => {
      //a Ctrl+C arrives twice, from the terminal and forwarded by main.js
      if (shutting_down) return;
      shutting_down = true;
      console.log(`Received ${signal} on master. Rounding up clients`);
      //softkill all chars, giving them chance to shutdown
      await Promise.all(
        Object.values(character_manage).map((char_block) => {
          char_block.enabled = false;
          return softkill_block(char_block);
        }),
      );
      console.log("now truly exiting");
      process.exit();
    }),
  );

  const tasks = Object.keys(character_manage).forEach((c_name) => {
    const char = character_manage[c_name];
    char.connected = false;
    if (char.enabled) {
      start_char(c_name);
    }
  });
  my_acc.add_listener(update_siblings_and_acc);
})().catch((e) => {
  console.error("failed to start caracAL", e);
});
