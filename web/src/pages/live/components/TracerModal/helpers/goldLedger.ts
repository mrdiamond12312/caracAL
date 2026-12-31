import { parse } from '../../StorageTab/helpers/format';

type TTrade = API.TTradeRow;

export const CAUSE_COLOR: Record<API.TDeathRow['cause'], string> = {
  mob: '#9887ef',
  player: '#ff6b6b',
  harakiri: '#ffffff',
  unknown: '#686868',
};

const INCOME_KINDS: TTrade['kind'][] = ['sell', 'loot', 'exchange'];

export const isIncome = ({ kind }: Pick<TTrade, 'kind'>) => INCOME_KINDS.includes(kind);

/** Every character's rows of one ledger store; no key means no rows yet */
export const ledgerRows = <T>(
  storage: API.TStorage,
  store: 'deathLog' | 'tradeLog' | 'exchangeLog' | 'killLog' | 'upgradeLog',
) => {
  const prefix = `cstore_${store}:`;
  return Object.entries(storage.local).flatMap(([key, raw]) => {
    const rows = key.startsWith(prefix) ? parse(raw) : undefined;
    if (!Array.isArray(rows)) return [];
    return rows.map((row: T) => ({ ...row, who: key.slice(prefix.length) }));
  });
};

/** Income and expense, over all rows. Deaths' tomeGold stays out: the tome is in the trades as its buy */
export const totalsOf = (trades: TTrade[]) => {
  const totals = { income: 0, expense: 0 };
  for (const trade of trades) totals[isIncome(trade) ? 'income' : 'expense'] += trade.gold;
  return totals;
};

/** The totals per stretch of time, oldest first */
export const cashflow = (trades: TTrade[], bucketMs: number) => {
  const buckets = new Map<number, TTrade[]>();
  for (const trade of trades) {
    const at = trade.at - (trade.at % bucketMs);
    buckets.set(at, [...(buckets.get(at) ?? []), trade]);
  }
  return [...buckets].map(([at, rows]) => ({ at, ...totalsOf(rows) })).sort((a, b) => a.at - b.at);
};

const FEES: Partial<Record<TTrade['kind'], string>> = {
  shoot: 'Merchant shots',
  craft: 'Crafting fees',
  dismantle: 'Dismantling fees',
  loot: 'Loot gold',
  exchange: 'Exchange rewards',
};

const JEWELRY = ['ring', 'earring', 'amulet', 'belt', 'orb'];
const ARMOR = ['chest', 'helmet', 'pants', 'shoes', 'gloves', 'cape', 'shield'];

const SUPPLIES: Record<string, string> = {
  tome: 'Tomes of Protection',
  uscroll: 'Upgrade scrolls',
  cscroll: 'Compound scrolls',
  pscroll: 'Stat scrolls',
  offering: 'Offerings',
  pot: 'Potions',
  elixir: 'Elixirs',
};

const categoryOf = ({ kind, item, player }: TTrade) => {
  if (FEES[kind]) return FEES[kind];
  if (player) return kind === 'buy' ? 'Bought from players' : 'Sold to players';
  const type: string = G.items[item]?.type;
  const verb = kind === 'buy' ? 'bought' : 'to NPCs';
  if (kind === 'buy' && SUPPLIES[type]) return SUPPLIES[type];
  if (type === 'weapon') return `Weapons ${verb}`;
  if (ARMOR.includes(type)) return `Armor ${verb}`;
  if (JEWELRY.includes(type)) return `Jewelry ${verb}`;
  return `Other items ${verb}`;
};

export type TCategory = {
  title: string;
  gold: number;
  items: { kind: TTrade['kind']; item: string; gold: number }[];
};

/** What the gold came from or went to, and the items in it, biggest first */
export const categories = (trades: TTrade[]): TCategory[] => {
  const found = new Map<string, TCategory>();
  for (const trade of trades) {
    const { kind, item, gold } = trade;
    if (!gold) continue;
    const title = categoryOf(trade);
    const category = found.get(title) ?? { title, gold: 0, items: [] };
    found.set(title, category);
    category.gold += gold;
    const same = category.items.find((other) => other.item === item);
    if (same) same.gold += gold;
    else category.items.push({ kind, item, gold });
  }
  const byGold = (a: { gold: number }, b: { gold: number }) => b.gold - a.gold;
  found.forEach(({ items }) => items.sort(byGold));
  return [...found.values()].sort(byGold);
};

export type TExchange = Pick<API.TExchangeRow, 'from' | 'fromLevel'> & {
  /** prizes that came out in all */
  times: number;
  prizes: Pick<API.TExchangeRow, 'got' | 'times' | 'q'>[];
};

/** The prizes per item put in, most frequent first */
export const exchanges = (rows: API.TExchangeRow[]): TExchange[] => {
  const found = new Map<string, TExchange>();
  for (const { from, fromLevel, got, times, q } of rows) {
    const key = `${from}:${fromLevel}`;
    const source = found.get(key) ?? { from, fromLevel, times: 0, prizes: [] };
    found.set(key, source);
    source.times += times;
    const same = source.prizes.find((prize) => prize.got === got);
    if (same) {
      same.times += times;
      same.q += q;
    } else source.prizes.push({ got, times, q });
  }
  const byTimes = (a: { times: number }, b: { times: number }) => b.times - a.times;
  found.forEach(({ prizes }) => prizes.sort(byTimes));
  return [...found.values()].sort(byTimes);
};

type TTries = Pick<API.TUpgradeRow, 'times' | 'wins' | 'gold'>;
export type TUpgradeItem = TTries & { item: string; levels: (TTries & { level: number })[] };
export type TUpgradeScroll = TTries & { scroll: string | null; items: TUpgradeItem[] };

/** Rows sharing a field's value, each group with its sums, most gold first */
const triesBy = <K extends keyof API.TUpgradeRow>(rows: API.TUpgradeRow[], field: K) =>
  [...new Set(rows.map((row) => row[field]))]
    .map((value) => {
      const own = rows.filter((row) => row[field] === value);
      const sum = (key: keyof TTries) => own.reduce((total, row) => total + row[key], 0);
      return { value, own, times: sum('times'), wins: sum('wins'), gold: sum('gold') };
    })
    .sort((a, b) => b.gold - a.gold || b.times - a.times);

/** What each scroll went into, by item and then by the level before the try */
export const upgrades = (rows: API.TUpgradeRow[]): TUpgradeScroll[] =>
  triesBy(rows, 'scroll').map(({ value: scroll, own: ofScroll, ...tries }) => ({
    scroll,
    ...tries,
    items: triesBy(ofScroll, 'item').map(({ value: item, own: ofItem, ...itemTries }) => ({
      item,
      ...itemTries,
      levels: triesBy(ofItem, 'level').map(({ value: level, own: _, ...levelTries }) => ({
        level,
        ...levelTries,
      })),
    })),
  }));

export type TDeathMark = {
  who: string;
  /** the last death of the stretch, so its marks stand side by side */
  at: number;
  causes: [cause: API.TDeathRow['cause'], count: number][];
  /** its place among the marks of the same stretch */
  row: number;
};

/** One mark per character in each stretch of time, with what it died of */
export const deathMarks = (
  deaths: (API.TDeathRow & { who: string })[],
  bucketMs: number,
): TDeathMark[] => {
  const buckets = new Map<number, typeof deaths>();
  for (const death of deaths) {
    const bucket = Math.floor(death.at / bucketMs);
    buckets.set(bucket, [...(buckets.get(bucket) ?? []), death]);
  }
  return [...buckets.values()].flatMap((near) => {
    const at = Math.max(...near.map((death) => death.at));
    return [...new Set(near.map(({ who }) => who))].map((who, row) => {
      const counts = new Map<API.TDeathRow['cause'], number>();
      for (const death of near)
        if (death.who === who) counts.set(death.cause, (counts.get(death.cause) ?? 0) + 1);
      return { who, at, causes: [...counts], row };
    });
  });
};
