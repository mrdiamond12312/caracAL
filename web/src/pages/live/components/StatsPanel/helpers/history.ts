export const HOUR = 3600e3;
export const RANGES: [label: string, ms: number][] = [
  ['1h', HOUR],
  ['6h', 6 * HOUR],
  ['24h', 24 * HOUR],
  ['7d', 7 * 24 * HOUR],
];

export const timeTick = (rangeMs: number) => (at: number) =>
  new Date(at).toLocaleString([], {
    hour12: false,
    ...(rangeMs > 24 * HOUR ? { weekday: 'short' } : { hour: '2-digit', minute: '2-digit' }),
  });

export const AXIS = { stroke: 'rgb(255 255 255 / 0.35)', fontSize: 12, tickLine: false };

/** The merchant collects everyone's gold, so the team total is what counts */
export const teamGold = (samples: API.THistorySample[]) => {
  // a character missing from a sample (reconnecting) keeps its last gold, so the total doesn't dive
  const lastGold: Record<string, number> = {};
  return samples.map((sample) => {
    for (const [name, char] of Object.entries(sample.chars))
      if (typeof char.gold === 'number') lastGold[name] = char.gold;
    return { at: sample.at, value: Object.values(lastGold).reduce((sum, value) => sum + value, 0) };
  });
};

/** For every line and area. Hand the chart the same array until its data changes, a new one cuts the animation short */
export const ANIMATION = {
  isAnimationActive: !matchMedia('(prefers-reduced-motion: reduce)').matches,
  animationDuration: 600,
};
