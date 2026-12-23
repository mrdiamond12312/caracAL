const { STAT_BEAT_INTERVAL } = require("./src/CONSTANTS.js");

const STAT_FIELDS = [
  "rip",
  "hp",
  "max_hp",
  "mp",
  "max_mp",
  "level",
  "xp",
  "max_xp",
  "gold",
  "party",
  "isize",
  "esize",
  "cc",
  "ping",
  "ctype",
  "map",
  "in",
  "skin",
  "cx",
  "angle",
  "moving",
  "target",
  "items",
  "slots",
  "pdps",
  //conditions: burn intensity and debuffs for the combat text
  "s",
  //channels, town() shows the transport animation
  "c",
  //walk cycle pace, merchant stand and gear glow
  "speed",
  "stand",
  "pzazz",
  //the live map's character card
  "attack",
  "frequency",
  "range",
  "armor",
  "resistance",
  "crit",
  "evasion",
  "lifesteal",
  "goldm",
  "luckm",
  "xpm",
];

//a monster's stats for its card, sent only where they differ from G.monsters, which the page has
const MONSTER_STATS = [
  "attack",
  "frequency",
  "range",
  "armor",
  "resistance",
  "evasion",
  "avoidance",
  "reflection",
  "dreturn",
  "lifesteal",
];

//only what the live map draws, sent 20 times a second
function pack_entity(ent, def) {
  return {
    ...(def && pick(ent, MONSTER_STATS.filter((x) => ent[x] !== def[x]))),
    id: ent.id,
    name: ent.name,
    mtype: ent.mtype,
    ctype: ent.ctype,
    skin: ent.skin,
    cx: ent.cx,
    x: ent.real_x,
    y: ent.real_y,
    angle: ent.angle,
    moving: ent.moving,
    hp: ent.hp,
    max_hp: ent.max_hp,
    mp: ent.mp,
    max_mp: ent.max_mp,
    level: ent.level,
    //players: the party's chief and the account owner, which the nearby list groups by
    party: ent.party,
    owner: ent.owner,
    //players: false while someone is at the keyboard, else true, "code" or "bot"
    afk: ent.type === "character" ? ent.afk || false : undefined,
    pdps: ent.pdps,
    s: ent.s,
    target: ent.target,
    rip: ent.rip,
    //town channel, teleport arrival and blink motion drive the live map's effects
    c: ent.c,
    tp: ent.tp,
    motion: ent.motion,
    //npcs are live entities too; the map knows their kind by G.npcs[npc]
    npc: ent.npc,
    direction: ent.npc && ent.direction,
    speed: ent.speed,
    stand: ent.stand,
    pzazz: ent.pzazz,
    //weapons are drawn in hand, and a party hat colors skill lines; nothing else of the gear is needed
    slots: ent.slots && {
      mainhand: ent.slots.mainhand && pick(ent.slots.mainhand, ["name", "level"]),
      offhand: ent.slots.offhand && pick(ent.slots.offhand, ["name", "level"]),
      helmet: ent.slots.helmet && pick(ent.slots.helmet, ["name"]),
    },
  };
}

//the hit fields the client and the live map's combat text read
const HIT_FIELDS = [
  "id",
  "hid",
  "damage",
  "heal",
  "crit",
  "evade",
  "miss",
  "avoid",
  "reflect",
  "goldsteal",
  "dreturn",
  "source",
  "pid",
  "aoe",
  "splash",
  "kill",
  "mp_damage",
  "mp_restored",
  "guardian",
  "guardian_mp",
  "lifesteal",
  "manasteal",
  "shield_reaction",
  "projectile",
  "stacked",
  "x",
  "y",
];

//the action fields the live map needs to fly projectiles
const ACTION_FIELDS = [
  "attacker",
  "target",
  "projectile",
  "pid",
  "source",
  "heal",
  "x",
  "y",
  "shield",
];

const pick = (data, fields) => {
  const result = {};
  fields.forEach((x) => data[x] !== undefined && (result[x] = data[x]));
  return result;
};

function register_stat_beat(g_con) {
  //hits seen since the last beat, shipped with it
  let hits = [];
  let actions = [];
  let texts = [];
  //skill effects: the client's ui events and teleport-out disappears
  let fx = [];
  //the runner starts after the game's start event, but a missing socket must not take the beat down
  g_con.socket?.on("hit", (data) => hits.push(pick(data, HIT_FIELDS)));
  g_con.socket?.on("action", (data) => actions.push(pick(data, ACTION_FIELDS)));
  //the server's own floating texts, which the client paints with d_text too
  g_con.socket?.on("disappearing_text", (data) =>
    texts.push(pick(data, ["message", "id", "x", "y", "args"])),
  );
  g_con.socket?.on("ui", (data) => {
    //item payloads can be large and the map only shows which item it is
    const { item, ...rest } = data;
    const name = typeof item === "string" ? item : item?.name;
    fx.push({ event: "ui", ...rest, ...(name && { item: { name, skin: item.skin } }) });
  });
  g_con.socket?.on("disappear", (data) => {
    if (data.effect || data.invis) fx.push({ event: "disappear", ...pick(data, ["id", "effect", "invis"]) });
  });
  g_con.socket?.on("light", (data) => fx.push({ event: "light", name: data.name }));
  g_con.socket?.on("upgrade", (data) =>
    fx.push({ event: "upgrade", ...pick(data, ["type", "success"]) }),
  );
  g_con.socket?.on("emote", (data) =>
    fx.push({ event: "emote", type: data.name, name: data.player, ...pick(data, ["target", "variation"]) }),
  );
  g_con.socket?.on("tavern", (data) => {
    if (["bet", "won", "lost"].includes(data.event) && !["wheel", "slots"].includes(data.type))
      fx.push({ event: "tavern", type: data.event, ...pick(data, ["name", "net", "gold"]) });
  });
  g_con.caracAL.stat_beat = setInterval(() => {
    const character = g_con.character;
    const result = { type: "stat_beat" };
    STAT_FIELDS.forEach((x) => (result[x] = character[x]));
    result.x = character.real_x;
    result.y = character.real_y;
    const targeting = g_con.entities[character.target];
    result.t_mtype = (targeting && targeting.mtype) || null;
    result.t_name = (targeting && targeting.name) || null;
    result.current_status = g_con.current_status;
    //chests on this map: the live map draws them and plays the opening when one leaves the list
    result.chests = Object.values(g_con.chests || {})
      .filter((chest) => chest.map === character.map)
      .map((chest) => pick(chest, ["id", "x", "y", "chest"]));
    result.entities = Object.values(g_con.entities)
      .filter((ent) => !ent.dead)
      .map((ent) => pack_entity(ent, g_con.G?.monsters[ent.mtype]));
    result.hits = hits;
    result.actions = actions;
    result.texts = texts;
    result.fx = fx;
    fx = [];
    hits = [];
    actions = [];
    texts = [];
    process.send(result);
  }, STAT_BEAT_INTERVAL);
}

exports.register_stat_beat = register_stat_beat;
