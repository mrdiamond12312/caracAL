// vendored unchanged from enhance-comm-ui@cf8c960 src/ui/chrome/effectRing.ts
/** The ring around a themed effect icon: `--fx-left` runs from 1 (full) to 0. */

/** Longer effects move too slowly to see; the icon's clock sets those. */
const ANIMATE_MAX_MS = 60_000;
const REFILL_MS = 200;
/** A ring has about this many pixels around, so more steps would only cost. */
const STEPS = 120;
/** Less is the jitter of a re-broadcast timer. */
const SAME_END_MS = 100;

export type EffectRing = { endsAt: number; full: number; animation?: Animation };

const share = (endsAt: number, full: number, now: number) =>
  Math.min(1, Math.max(0, (endsAt - now) / full));

/** From what the ring shows, a quick refill if there is more, then evenly down to 0. */
export function ringFrames(
  shown: number,
  remaining: number,
  full: number,
): Keyframe[] {
  const refill = shown < remaining / full ? Math.min(REFILL_MS, remaining / 2) : 0;
  const left = Math.min(1, (remaining - refill) / full);
  const easing = `steps(${Math.max(1, Math.ceil(left * STEPS))})`;
  const drain = [
    { "--fx-left": left, offset: refill / remaining, easing },
    { "--fx-left": 0, offset: 1 },
  ] as Keyframe[];
  return refill ? [{ "--fx-left": shown, offset: 0 } as Keyframe, ...drain] : drain;
}

/** One animation for the whole countdown, replaced only when the effect's end moves. */
export function syncRing(
  el: HTMLElement,
  ring: EffectRing | null,
  endsAt: number,
  full: number,
): EffectRing | null {
  const now = Date.now();
  const isSame =
    ring && ring.full === full && Math.abs(ring.endsAt - endsAt) < SAME_END_MS;
  if (isSame) return ring;
  ring?.animation?.cancel();
  if (!(endsAt > now)) return null;

  const next: EffectRing = { endsAt, full };
  const isStill =
    full > ANIMATE_MAX_MS ||
    !el.animate ||
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (isStill) return next;
  const remaining = endsAt - now;
  const shown = ring ? share(ring.endsAt, ring.full, now) : remaining / full;
  next.animation = el.animate(ringFrames(shown, remaining, full), {
    duration: remaining,
    fill: "forwards",
  });
  return next;
}
