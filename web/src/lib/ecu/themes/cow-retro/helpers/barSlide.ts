// vendored unchanged from enhance-comm-ui@cf8c960 src/themes/cow-retro/helpers/barSlide.ts
export const SLIDE_MS = 600;
/** Share of the bar too small to see, like a tick of regeneration */
const MIN_SLIDE = 0.01;

export type TBarSlide = {
  value: number;
  max: number;
  /** how full the bar is */
  ratio: number;
  /** where the slide towards `ratio` started; equal to it when there is none */
  from: number;
  startedAt: number;
};

/** The slide spans exactly what was lost or gained. Quick hits add to what is left of the last one. */
export const nextBarSlide = (
  last: TBarSlide | null,
  value: number,
  max: number,
  now: number,
): TBarSlide => {
  if (last && last.value === value && last.max === max) return last;
  const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  // a new maximum, as from changed gear, is neither damage nor healing
  if (!last || last.max !== max) return { value, max, ratio, from: ratio, startedAt: now };

  const left = Math.max(0, 1 - (now - last.startedAt) / SLIDE_MS);
  const shown = last.ratio + (last.from - last.ratio) * left;
  const isTurning = (ratio - last.ratio) * (last.ratio - last.from) < 0;
  // a heal after a hit shows its own size, but a regeneration tick does not wipe the hit
  const isNewStart = isTurning && Math.abs(ratio - last.ratio) >= MIN_SLIDE;
  const start = isNewStart ? last.ratio : shown;
  const from = Math.abs(start - ratio) < MIN_SLIDE ? ratio : start;
  return { value, max, ratio, from, startedAt: now };
};
