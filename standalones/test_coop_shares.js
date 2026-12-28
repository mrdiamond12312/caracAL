// self-check of the live map's COOP shares: node standalones/test_coop_shares.js
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const web = path.join(__dirname, "../web");
const ts = require(require.resolve("typescript", { paths: [web] }));

const file = path.join(web, "src/pages/live/components/StatsPanel/helpers/coop.ts");
const compiled = { exports: {} };
new Function(
  "exports",
  ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: "CommonJS", target: "ES2022" },
  }).outputText,
)(compiled.exports);
const { coopShares } = compiled.exports;

const coop = (id, p) => ({ coop: { id, p } });
const entities = [
  { id: "7", mtype: "franky", name: "Franky" },
  { id: "8", mtype: "crabxx" },
  { id: "9", mtype: "goo" },
  { id: "Low", ctype: "mage", s: coop("7", 100) },
  { id: "Other", ctype: "rogue", s: coop("8", 50) },
  { id: "Gone", ctype: "rogue", s: coop("dead boss", 999) },
  { id: "Idle", ctype: "rogue" },
];
const self = { id: "Me", ctype: "warrior", s: coop("7", 300) };

const v1 = coopShares(entities, self, false);
assert.deepEqual(
  v1.map((boss) => [boss.name, boss.players.map(({ name, share }) => [name, share])]),
  [
    ["Franky", [["Me", 0.75], ["Low", 0.25]]],
    ["crabxx", [["Other", 1]]],
  ],
);
// the server's own formula, node/server.js issue_monster_awards
const [me] = coopShares(entities, self, true)[0].players;
assert.equal(me.share, 300 ** 0.65 / (0.1 + 300 ** 0.65 + 100 ** 0.65));
console.log("ok");
