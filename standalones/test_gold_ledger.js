// self-check of the Tracer modal's ledger sums: node standalones/test_gold_ledger.js
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const web = path.join(__dirname, "../web");
const ts = require(require.resolve("typescript", { paths: [web] }));

const load = (file) => {
  const compiled = { exports: {} };
  new Function(
    "exports",
    "require",
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: { module: "CommonJS", target: "ES2022" },
    }).outputText,
  )(compiled.exports, (id) => load(path.join(path.dirname(file), `${id}.ts`)));
  return compiled.exports;
};
global.G = {
  items: {
    xptome: { type: "tome" },
    scroll0: { type: "uscroll" },
    ringsj: { type: "ring" },
  },
};
const {
  ledgerRows,
  totalsOf,
  cashflow,
  categories,
  isIncome,
  exchanges,
  upgrades,
  deathMarks,
} = load(
  path.join(web, "src/pages/live/components/TracerModal/helpers/goldLedger.ts"),
);

const at = 1798416000000;
const row = (kind, item, gold, hour = 0) => ({
  at: at + hour * 3600e3,
  kind,
  item,
  level: 0,
  player: null,
  event: null,
  q: 1,
  gold,
});
const storage = {
  local: {
    "cstore_tradeLog:Merchant": JSON.stringify([
      row("shoot", "bat", 50),
      row("buy", "scroll0", 10),
      row("buy", "xptome", 3200000),
      row("sell", "ringsj", 999),
      row("buy", "xptome", 3200000, 1),
    ]),
    "cstore_tradeLog:Mage": JSON.stringify([
      row("buy", "scroll0", 5),
      row("loot", "gold", 999),
    ]),
    "cstore_deathLog:Mage": JSON.stringify([
      { at, cause: "mob", tome: true, tomeGold: 3200000, lostGold: 0 },
    ]),
    "cstore_tradeLog:Broken": "[{",
  },
  session: {},
};

const trades = ledgerRows(storage, "tradeLog");
// characters add up, and the death's tomeGold is not counted next to the tome's buy
assert.deepStrictEqual(totalsOf(trades), { income: 1998, expense: 6400065 });
assert.deepStrictEqual(cashflow(trades, 3600e3), [
  { at, income: 1998, expense: 3200065 },
  { at: at + 3600e3, income: 0, expense: 3200000 },
]);
assert.deepStrictEqual(
  categories(trades.filter((trade) => !isIncome(trade))).map(
    ({ title, gold }) => [title, gold],
  ),
  [
    ["Tomes of Protection", 6400000],
    ["Merchant shots", 50],
    ["Upgrade scrolls", 15],
  ],
);
assert.deepStrictEqual(
  categories(trades.filter(isIncome)).map(({ title }) => title),
  ["Jewelry to NPCs", "Loot gold"],
);
assert.equal(ledgerRows(storage, "deathLog")[0].who, "Mage");
// the same prize adds up over hours and characters, nothing (null) is a prize of its own
const prize = (got, times, q) => ({
  at,
  from: "candy1",
  fromLevel: 0,
  got,
  times,
  q,
});
assert.deepStrictEqual(
  exchanges([prize("gem0", 1, 1), prize(null, 2, 0), prize("gem0", 3, 5)]),
  [
    {
      from: "candy1",
      fromLevel: 0,
      times: 6,
      prizes: [
        { got: "gem0", times: 4, q: 6 },
        { got: null, times: 2, q: 0 },
      ],
    },
  ],
);
// scrolls, their items and the items' levels add up, each with the most gold first
const tries = (scroll, item, level, times, wins, gold) => ({
  at,
  item,
  level,
  scroll,
  offering: null,
  times,
  wins,
  q: times,
  gold,
});
assert.deepStrictEqual(
  upgrades([
    tries(null, "ringsj", 0, 1, 1, 0),
    tries("scroll2", "ringsj", 7, 1, 1, 10),
    tries("scroll2", "sword", 7, 2, 1, 20),
    tries("scroll2", "sword", 8, 3, 0, 30),
    tries("scroll2", "sword", 7, 2, 1, 20),
  ]),
  [
    {
      scroll: "scroll2",
      times: 8,
      wins: 3,
      gold: 80,
      items: [
        {
          item: "sword",
          times: 7,
          wins: 2,
          gold: 70,
          levels: [
            { level: 7, times: 4, wins: 2, gold: 40 },
            { level: 8, times: 3, wins: 0, gold: 30 },
          ],
        },
        {
          item: "ringsj",
          times: 1,
          wins: 1,
          gold: 10,
          levels: [{ level: 7, times: 1, wins: 1, gold: 10 }],
        },
      ],
    },
    {
      scroll: null,
      times: 1,
      wins: 1,
      gold: 0,
      items: [
        {
          item: "ringsj",
          times: 1,
          wins: 1,
          gold: 0,
          levels: [{ level: 0, times: 1, wins: 1, gold: 0 }],
        },
      ],
    },
  ],
);
// one mark per character and hour, with its causes; all of an hour's marks stand at its last death
const death = (minutes, cause, who = "Mage") => ({
  who,
  at: at + minutes * 60e3,
  cause,
});
assert.deepStrictEqual(
  deathMarks(
    [
      death(5, "mob"),
      death(50, "mob"),
      death(20, "player"),
      death(30, "harakiri", "Merch"),
      death(70, "mob"),
    ],
    3600e3,
  ),
  [
    {
      who: "Mage",
      at: at + 50 * 60e3,
      causes: [
        ["mob", 2],
        ["player", 1],
      ],
      row: 0,
    },
    {
      who: "Merch",
      at: at + 50 * 60e3,
      causes: [["harakiri", 1]],
      row: 1,
    },
    { who: "Mage", at: at + 70 * 60e3, causes: [["mob", 1]], row: 0 },
  ],
);
// no key yet: no rows
assert.deepStrictEqual(ledgerRows({ local: {}, session: {} }, "deathLog"), []);
console.log("ok");
