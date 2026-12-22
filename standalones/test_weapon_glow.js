// self-check of the live map's weapon glow: node standalones/test_weapon_glow.js
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const web = path.join(__dirname, "../web");
const ts = require(require.resolve("typescript", { paths: [web] }));

const compiled = { exports: {} };
new Function(
  "exports",
  ts.transpileModule(
    fs.readFileSync(path.join(web, "src/utils/glow.ts"), "utf8"),
    { compilerOptions: { module: "CommonJS", target: "ES2022" } },
  ).outputText,
)(compiled.exports);

// a wall of blue on the left, in a dull gold +13 glow
const size = 21;
const source = new Uint8ClampedArray(size * size * 4);
for (let y = 0; y < size; y++)
  for (let x = 0; x < 5; x++)
    source.set([10, 20, 200, 255], (y * size + x) * 4);
const glow = { distance: 20, strength: 13, color: "#9D7B1B" };
const pixels = compiled.exports.glowPixels(source, size, size, glow);
const at = (x) => [
  ...pixels.slice((10 * size + x) * 4, (10 * size + x) * 4 + 4),
];

assert.deepEqual(at(2), [10, 20, 200, 255], "the weapon itself is untouched");
const [red, green, blue, alpha] = at(5);
assert.ok(
  red === 255 && green > 200 && blue < 100 && alpha === 255,
  `dull gold burns yellow next to it: ${at(5)}`,
);
assert.deepEqual(at(20).slice(0, 3), [157, 123, 27], "its own colour far out");
assert.ok(at(20)[3] < 255, "and it fades");
console.log("weapon glow ok");
