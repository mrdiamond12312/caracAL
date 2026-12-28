type TKill = API.TKillRow;

/** The whole party logs the same kill, so of each hour, realm and mob only the fullest count is taken */
export const partyKills = (rows: TKill[]): TKill[] => {
  const fullest = new Map<string, TKill>();
  for (const row of rows) {
    const key = `${row.at}:${row.server}:${row.mob}`;
    if (row.kills > (fullest.get(key)?.kills ?? 0)) fullest.set(key, row);
  }
  return [...fullest.values()];
};

/** Average luck the drops rolled at, 1.6 is +60%; undefined without kills */
export const luckOf = (rows: TKill[]) => {
  const kills = rows.reduce((sum, row) => sum + row.kills, 0);
  return kills ? rows.reduce((sum, row) => sum + row.luckPct, 0) / kills / 100 : undefined;
};

/** Most killed first */
export const killsByMob = (rows: TKill[]) =>
  [...new Set(rows.map(({ mob }) => mob))]
    .map((mob) => {
      const own = rows.filter((row) => row.mob === mob);
      return { mob, kills: own.reduce((sum, row) => sum + row.kills, 0), luck: luckOf(own)! };
    })
    .sort((a, b) => b.kills - a.kills);

/** Chests opened. Older rows have no baseGold, they stay out of the average goldm */
export const lootOf = (trades: API.TTradeRow[]) => {
  const loot = trades.filter(({ kind }) => kind === 'loot');
  const known = loot.filter(({ baseGold }) => baseGold);
  const base = known.reduce((sum, { baseGold }) => sum + baseGold!, 0);
  const bonus = known.reduce((sum, { gold }) => sum + gold, 0) - base;
  return {
    gold: loot.reduce((sum, { gold }) => sum + gold, 0),
    base,
    bonus,
    goldm: base ? 1 + bonus / base : undefined,
  };
};

export type TEfficiency = { at: number; kills: number; luck?: number; goldm?: number };

/** Kills, luck and goldm per stretch of time, oldest first */
export const efficiency = (
  kills: TKill[],
  trades: API.TTradeRow[],
  bucketMs: number,
): TEfficiency[] => {
  const bucketOf = ({ at }: { at: number }) => at - (at % bucketMs);
  return [...new Set([...kills, ...trades.filter(({ kind }) => kind === 'loot')].map(bucketOf))]
    .sort((a, b) => a - b)
    .map((at) => {
      const killed = kills.filter((row) => bucketOf(row) === at);
      return {
        at,
        kills: killed.reduce((sum, row) => sum + row.kills, 0),
        luck: luckOf(killed),
        goldm: lootOf(trades.filter((row) => bucketOf(row) === at)).goldm,
      };
    });
};

/** Average damage taken and healing done a second per character, the one who tanks most first */
export const tanking = (samples: API.THistorySample[]) => {
  const sums = new Map<string, { taken: number; healed: number; count: number }>();
  for (const { chars } of samples)
    for (const [who, { taken, healed }] of Object.entries(chars)) {
      // sampled before caracAL counted it
      if (taken === undefined) continue;
      const sum = sums.get(who) ?? { taken: 0, healed: 0, count: 0 };
      sums.set(who, sum);
      sum.taken += taken;
      sum.healed += healed ?? 0;
      sum.count += 1;
    }
  return [...sums]
    .map(([who, { taken, healed, count }]) => ({
      who,
      taken: taken / count,
      healed: healed / count,
    }))
    .sort((a, b) => b.taken - a.taken);
};

/** Deaths per killer, most first */
export const killers = (deaths: API.TDeathRow[]) => {
  const found = new Map<string, Pick<API.TDeathRow, 'cause' | 'by'> & { times: number }>();
  for (const { cause, by } of deaths) {
    const key = `${cause}:${by}`;
    const same = found.get(key) ?? { cause, by, times: 0 };
    found.set(key, same);
    same.times += 1;
  }
  return [...found.values()].sort((a, b) => b.times - a.times);
};
