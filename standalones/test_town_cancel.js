// self-check that a cancelled town() ends its animation: node standalones/test_town_cancel.js
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const web = path.join(__dirname, "../web");
const ts = require(require.resolve("typescript", { paths: [web] }));

const load = (name) => {
  const file = path.join(
    web,
    "src/pages/live/components/MapCanvas/helpers",
    name,
  );
  const exported = {};
  new Function(
    "exports",
    "require",
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: { module: "CommonJS", target: "ES2022" },
    }).outputText,
  )(exported, () => ({ directionOf: () => 0 }));
  return exported;
};
global.G = { animations: { transport: {} }, npcs: {} };
let now = 1e6;
Date.now = () => now;

const fx = load("fx.ts").createFx();
const step = load("skillFx.ts").createStateFx(fx, () => {});
const frame = (entity) => step({ id: "a", ...entity }, { x: 0, y: 0 });

// `tp` never clears in caracAL's client, so it stays set all along
frame({ tp: 1 });
assert.ok(fx.hasAnim("a", "transport"), "an arrival plays");
now += 200;
frame({ tp: 1 });
assert.ok(!fx.hasAnim("a", "transport"), "and ends");
frame({ tp: 1, c: { town: { ms: 3000 } } });
now += 1000;
assert.ok(fx.hasAnim("a", "transport"), "town plays");
assert.ok(fx.look("a").alpha < 1, "and fades");
frame({ tp: 1, c: {} });
assert.ok(!fx.hasAnim("a", "transport"), "a cancelled town stops");
assert.equal(fx.look("a").alpha, 1, "and is solid again");
console.log("town cancel ok");
