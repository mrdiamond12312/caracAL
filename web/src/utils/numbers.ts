const UNITS: [number, string][] = [
  [1e12, 'T'],
  [1e9, 'B'],
  [1e6, 'M'],
  [1e3, 'k'],
];

/** 1234567 -> 1.23M */
export const humanize = (value: number) => {
  const unit = UNITS.find(([size]) => Math.abs(value) >= size);
  if (!unit) return String(Math.round(value));
  return `${Number((value / unit[0]).toPrecision(3))}${unit[1]}`;
};

/** XP since level 1, so a level-up keeps the line climbing instead of dropping to 0 */
export const totalXp = (level: number, xp: number) => {
  let total = xp;
  for (let l = 1; l < level; l++) total += G.levels[l] ?? 0;
  return total;
};
