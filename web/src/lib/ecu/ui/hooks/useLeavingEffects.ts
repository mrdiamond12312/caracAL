// vendored unchanged from enhance-comm-ui@cf8c960 src/ui/hooks/useLeavingEffects.ts
import { getReact } from "../../host/react";
import { activeTheme } from "../../themes";

export type ShownEffect<T> = {
  effect: T;
  /** When it ended; it stays for the theme's exit animation. */
  leftAt?: number;
};

/** The row as last shown, updated: ended effects keep their place for `exitMs`, new ones go last. */
export function keepLeaving<T extends { id: string }>(
  shown: ShownEffect<T>[],
  current: T[],
  now: number,
  exitMs: number,
): ShownEffect<T>[] {
  const fresh = new Map(current.map((effect) => [effect.id, effect]));
  const next: ShownEffect<T>[] = [];
  for (const { effect, leftAt = now } of shown) {
    const live = fresh.get(effect.id);
    if (live) next.push({ effect: live });
    else if (now - leftAt < exitMs) next.push({ effect, leftAt });
    fresh.delete(effect.id);
  }
  fresh.forEach((effect) => next.push({ effect }));
  return next;
}

/** Effects to draw, with those that just ended. Without a theme's exit animation: just `current`. */
export function useLeavingEffects<T extends { id: string }>(
  current: T[],
): ShownEffect<T>[] {
  const React = getReact();
  const exitMs = activeTheme().effectExitMs || 0;
  const redraw = React.useReducer((count: number) => count + 1, 0)[1];
  const shownRef = React.useRef([] as ShownEffect<T>[]);
  const shown = keepLeaving(shownRef.current, current, Date.now(), exitMs);
  shownRef.current = shown;

  // The HUD only redraws when something changes, so an ended effect needs its own wake-up.
  React.useEffect(() => {
    const firstLeft = Math.min(...shown.map((s) => s.leftAt ?? Infinity));
    if (firstLeft === Infinity) return undefined;
    const timer = setTimeout(redraw, firstLeft + exitMs - Date.now());
    return () => clearTimeout(timer);
  });
  return shown;
}
