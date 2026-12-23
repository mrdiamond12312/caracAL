// self-check of the live map's projectile tails: node standalones/test_projectile_tails.js
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const web = path.join(__dirname, "../web");
const ts = require(require.resolve("typescript", { paths: [web] }));

const file = path.join(
  web,
  "src/pages/live/components/MapCanvas/helpers/projectileTails.ts",
);
const compiled = { exports: {} };
new Function(
  "exports",
  ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: "CommonJS", target: "ES2022" },
  }).outputText,
)(compiled.exports);
const { createTail, growTail, drawTail } = compiled.exports;

for (const bare of ["momentum", "wmomentum", "stone", "stone_k", "toString"])
  assert.equal(createTail(bare), undefined, `${bare} flies bare`);

// the same flight sheds the same bits at any frame rate
const fly = (frames) => {
  const tail = createTail("fireball");
  for (let i = 0; i <= frames; i++)
    growTail(tail, { x: (i / frames) * 99, y: 0 }, (i / frames) * 300);
  return tail;
};
assert.equal(fly(3).bits.length, 19);
assert.equal(fly(60).bits.length, 19);

// a landed tail fades, then reports it is done
const ctx = new Proxy(
  { createLinearGradient: () => ({ addColorStop() {} }) },
  { get: (target, key) => target[key] ?? (() => {}), set: () => true },
);
const tail = fly(20);
assert.equal(drawTail(ctx, tail, 310), true);
assert.equal(drawTail(ctx, tail, 2000), false);

// a pouch's bomb is its few pixel runs until it blows up in a flash and eight pieces
const rects = (at) => {
  let count = 0;
  const bomb = createTail("pouch");
  growTail(bomb, { x: 0, y: 0 }, 0);
  growTail(bomb, { x: 24, y: 0 }, 0);
  bomb.path = [];
  const counting = new Proxy(ctx, {
    get: (target, key) => (key === "fillRect" ? () => count++ : target[key]),
  });
  drawTail(counting, bomb, at);
  return count;
};
assert.equal(rects(100), 10);
assert.equal(rects(540), 9);
assert.equal(rects(740), 8);
assert.equal(rects(750), 0);

// a glowing weapon's ribbon shows even on a tail with no streak, then fades
const ribbons = (glow) => {
  let count = 0;
  const wand = createTail("wandy", glow);
  growTail(wand, { x: 0, y: 0 }, 0);
  growTail(wand, { x: 50, y: 0 }, 100);
  const counting = new Proxy(ctx, {
    get: (target, key) => (key === "fill" ? () => count++ : target[key]),
  });
  drawTail(counting, wand, 110);
  assert.equal(drawTail(counting, wand, 2000), false);
  return count;
};
assert.equal(ribbons(), 0);
assert.equal(ribbons("#EA6238"), 3);
console.log("projectile tails ok");
