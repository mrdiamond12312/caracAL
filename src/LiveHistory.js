const fs = require("node:fs");

//one sample per character every SAMPLE_MS, kept for KEEP_MS, survives restarts
const SAMPLE_MS = 30e3;
const KEEP_MS = 7 * 24 * 3600e3;
//the graphs never need more points than this for any range
const MAX_POINTS = 600;

//history of gold, level, xp, pdps and damage dealt, appended to a jsonl file
class LiveHistory {
  #path;
  #samples = [];
  #damage = {};
  #taken = {};
  #healed = {};
  #timer;

  constructor(path, get_beats) {
    this.#path = path;
    this.#load();
    this.#timer = setInterval(() => this.sample(get_beats()), SAMPLE_MS);
  }

  #load() {
    if (!fs.existsSync(this.#path)) return;
    const cutoff = Date.now() - KEEP_MS;
    const lines = fs.readFileSync(this.#path, "utf8").split("\n");
    for (const line of lines) {
      try {
        const sample = JSON.parse(line);
        if (sample.at >= cutoff) this.#samples.push(sample);
      } catch (e) {
        //a crash mid-write leaves at most one broken line, skip it
      }
    }
    //drop the expired lines from disk too
    if (this.#samples.length < lines.length - 1) {
      fs.writeFileSync(
        this.#path,
        this.#samples.map((x) => JSON.stringify(x) + "\n").join(""),
      );
    }
  }

  //damage a character dealt and took and what it healed, counted from its own socket only so hits are never doubled
  add_hits(char_name, hits) {
    for (const hit of hits) {
      if (hit.hid === char_name && hit.damage > 0) {
        this.#damage[char_name] = (this.#damage[char_name] || 0) + hit.damage;
      }
      if (hit.id === char_name && hit.damage > 0) {
        this.#taken[char_name] = (this.#taken[char_name] || 0) + hit.damage;
      }
      if (hit.hid === char_name && hit.heal > 0) {
        this.#healed[char_name] = (this.#healed[char_name] || 0) + hit.heal;
      }
    }
  }

  sample(beats) {
    const chars = {};
    const per_second = (sums, name) =>
      Math.round((sums[name] || 0) / (SAMPLE_MS / 1000));
    for (const [name, beat] of Object.entries(beats)) {
      chars[name] = {
        ctype: beat.ctype,
        gold: beat.gold,
        level: beat.level,
        xp: beat.xp,
        pdps: beat.pdps,
        dps: per_second(this.#damage, name),
        taken: per_second(this.#taken, name),
        healed: per_second(this.#healed, name),
      };
    }
    this.#damage = {};
    this.#taken = {};
    this.#healed = {};
    if (!Object.keys(chars).length) return;
    const sample = { at: Date.now(), chars };
    this.#samples.push(sample);
    const cutoff = Date.now() - KEEP_MS;
    while (this.#samples.length && this.#samples[0].at < cutoff) {
      this.#samples.shift();
    }
    fs.appendFile(this.#path, JSON.stringify(sample) + "\n", (e) => {
      if (e) console.warn("could not save live history", e);
    });
  }

  //samples within range_ms, thinned evenly to at most MAX_POINTS
  //shortcut: thinning keeps every nth sample, so a long range can skip a dps spike; average instead if that matters
  query(range_ms) {
    const cutoff = Date.now() - range_ms;
    const within = this.#samples.filter((x) => x.at >= cutoff);
    const step = Math.ceil(within.length / MAX_POINTS);
    return step <= 1 ? within : within.filter((x, i) => i % step === 0);
  }

  stop() {
    clearInterval(this.#timer);
  }
}

module.exports = LiveHistory;
