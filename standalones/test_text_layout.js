// self-check of the live map's combat text layout: node standalones/test_text_layout.js
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const web = path.join(__dirname, "../web");
const ts = require(require.resolve("typescript", { paths: [web] }));

const file = path.join(
  web,
  "src/pages/live/components/MapCanvas/helpers/textLayout.ts",
);
const compiled = { exports: {} };
new Function(
  "exports",
  ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: "CommonJS", target: "ES2022" },
  }).outputText,
)(compiled.exports);
const { createTextLayout, keepClear } = compiled.exports;

const hit = (w, important = true) => ({ key: {}, x: 0, y: 0, w, h: 12, important });
const assertClear = (labels, placed) => {
  const boxes = labels
    .filter((label) => placed.has(label.key))
    .map((label) => ({ ...label, ...placed.get(label.key) }));
  assert.equal(keepClear(boxes).length, boxes.length, "labels overlap");
};

// a pile of hits on one spot spreads out and stays apart while rising
const layout = createTextLayout();
const labels = Array.from({ length: 10 }, () => hit(40));
const name = { x: 0, y: 0, w: 50, h: 10 };
assert.equal(layout(labels, [name], 0).size, 10);
for (let now = 0; now < 2000; now += 16) {
  if (now === 480) labels.push(hit(40), hit(40));
  assertClear(labels, layout(labels, [name], now));
}

// a total that grows wider is moved clear of its neighbours
labels[3].w = 90;
let placed;
for (let now = 2000; now < 3000; now += 16) placed = layout(labels, [], now);
assertClear(labels, placed);

// no room: the minor label is left out and does not turn up late
const full = createTextLayout();
const minor = hit(40, false);
const wall = [{ x: 0, y: 500, w: 1000, h: 1000 }];
assert.equal(full([minor], wall, 0).size, 0);
assert.equal(full([minor], [], 1000).size, 0);

console.log("text layout ok");
