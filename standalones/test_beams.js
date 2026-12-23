// self-check of the live map's skill beams: node standalones/test_beams.js
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const web = path.join(__dirname, "../web");
const ts = require(require.resolve("typescript", { paths: [web] }));

const load = (name) => {
  const file = path.join(
    web,
    `src/pages/live/components/MapCanvas/helpers/${name}.ts`,
  );
  const exports = {};
  new Function(
    "exports",
    "require",
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: { module: "CommonJS", target: "ES2022" },
    }).outputText,
  )(exports, load);
  return exports;
};
const { createBeam, drawBeam, partyColors } = load("beams");

assert.equal(partyColors(undefined), undefined);
assert.equal(partyColors({ slots: { helmet: { name: "helmet" } } }), undefined);
for (let i = 0; i < 200; i++) {
  const pair = partyColors({ slots: { helmet: { name: "partyhat" } } });
  assert.equal(new Set(pair).size, 2, "two different colors");
}
assert.ok(partyColors({ slots: { mainhand: { name: "ornamentstaff" } } }));

assert.equal(createBeam("cleave", { x: 0, y: 0 }, { x: 9, y: 0 }), undefined);
const used = new Set();
let color;
const ctx = {
  set fillStyle(value) {
    color = value;
  },
  fillRect: () => used.add(color),
};
const hat = ["#111111", "#222222"];
const beam = createBeam("reflection", { x: 0, y: 0 }, { x: 150, y: 0 }, hat, 0);
assert.equal(drawBeam(ctx, beam, 300), true);
assert.deepEqual([...used].sort(), hat, "gems wear the hat's colors only");
assert.equal(drawBeam(ctx, beam, 2000), false);
// sent gold is a shower that ends; a sent item is its own icon in flight
const gold = createBeam("gold_sent", { x: 0, y: 0 }, { x: 90, y: 0 }, hat, 0);
assert.equal(drawBeam(ctx, gold, 1100), true);
assert.equal(drawBeam(ctx, gold, 1200), false);
let icons = 0;
ctx.drawImage = () => icons++;
const sent = createBeam("swap", { x: 0, y: 0 }, { x: 90, y: 0 }, hat, 0);
sent.icon = () => ({ width: 20, height: 20 });
drawBeam(ctx, sent, 200);
assert.equal(icons, 1, "only the named item, not what comes back");
console.log("beams ok");
