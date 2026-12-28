// self-check of the Tracer modal's efficiency sums and the damage taken in the history: node standalones/test_efficiency.js
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const web = path.join(__dirname, "../web");
const ts = require(require.resolve("typescript", { paths: [web] }));
const LiveHistory = require("../src/LiveHistory");

const compiled = { exports: {} };
new Function(
  "exports",
  ts.transpileModule(
    fs.readFileSync(
      path.join(
        web,
        "src/pages/live/components/TracerModal/helpers/efficiency.ts",
      ),
      "utf8",
    ),
    { compilerOptions: { module: "CommonJS", target: "ES2022" } },
  ).outputText,
)(compiled.exports);
const {
  partyKills,
  killsByMob,
  luckOf,
  lootOf,
  efficiency,
  tanking,
  killers,
} = compiled.exports;

const HOUR = 3600e3;
const at = 1798416000000;
const kill = (mob, kills, luckPct, hour = 0, server = "USIII") => ({
  at: at + hour * HOUR,
  mob,
  server,
  kills,
  luckPct,
});
// the second character saw 8 of the first one's 10 bats: 10 kills, not 18; another realm is its own
const kills = partyKills([
  kill("bat", 10, 1600),
  kill("bat", 8, 1200),
  kill("bat", 5, 500, 0, "EUI"),
  kill("goo", 1, 300, 1),
]);
assert.deepStrictEqual(killsByMob(kills), [
  { mob: "bat", kills: 15, luck: 1.4 },
  { mob: "goo", kills: 1, luck: 3 },
]);
assert.equal(luckOf([]), undefined);

const loot = (gold, baseGold, hour = 0) => ({
  at: at + hour * HOUR,
  kind: "loot",
  item: "gold",
  gold,
  baseGold,
});
// a row from before baseGold counts as looted but not in the bonus; a sale is no loot
const trades = [
  loot(150, 100),
  loot(70),
  loot(300, 100, 1),
  { ...loot(999, null), kind: "sell" },
];
assert.deepStrictEqual(lootOf(trades), {
  gold: 520,
  base: 200,
  bonus: 250,
  goldm: 2.25,
});
assert.equal(lootOf([]).goldm, undefined);
assert.deepStrictEqual(efficiency(kills, trades, HOUR), [
  { at, kills: 15, luck: 1.4, goldm: 1.5 },
  { at: at + HOUR, kills: 1, luck: 3, goldm: 3 },
]);

assert.deepStrictEqual(
  killers([
    { cause: "mob", by: "bat" },
    { cause: "harakiri", by: null },
    { cause: "mob", by: "bat" },
  ]),
  [
    { cause: "mob", by: "bat", times: 2 },
    { cause: "harakiri", by: null, times: 1 },
  ],
);

const file = path.join(os.tmpdir(), `caracal-history-${process.pid}.jsonl`);
const history = new LiveHistory(file, () => ({}));
history.stop();
history.add_hits("Tank", [
  { hid: "bat", id: "Tank", damage: 600 },
  { hid: "Tank", id: "bat", damage: 300 },
  // someone else's hit in view
  { hid: "bat", id: "Mage", damage: 900 },
]);
history.add_hits("Priest", [{ hid: "Priest", id: "Tank", heal: 1500 }]);
history.sample({ Tank: {}, Priest: {} });
history.sample({ Tank: {}, Priest: {} });
const samples = history.query(HOUR);
assert.deepStrictEqual(
  [samples[0].chars.Tank.dps, samples[0].chars.Tank.taken],
  [10, 20],
);
// averaged over both samples, the second one was quiet; a sample from before `taken` is left out
assert.deepStrictEqual(tanking([{ chars: { Tank: { dps: 5 } } }, ...samples]), [
  { who: "Tank", taken: 10, healed: 0 },
  { who: "Priest", taken: 0, healed: 25 },
]);
setTimeout(() => {
  fs.rmSync(file, { force: true });
  console.log("ok");
}, 200);
