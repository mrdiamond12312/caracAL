import { useRef } from 'react';

// longer than the impact frames, which start when a card first draws with its coming or going
const FRESH_MS = 1000;

export type TComing<T = API.TBeat> = { kind: 'came' | 'left'; at: number; beat: T };

/**
 * Characters (or nearby units) that came or went within the last second, with their last beat. Quiet while
 * `isUnsettled` and a second after: a feed that starts or returns brings everyone at once.
 */
export const useComings = <T>(beats: Record<string, T>, isUnsettled: boolean) => {
  const last = useRef({ beats, quietUntil: 0, comings: new Map<string, TComing<T>>() });
  const { current } = last;
  const now = Date.now();
  if (isUnsettled) current.quietUntil = now + FRESH_MS;
  if (now >= current.quietUntil && beats !== current.beats) {
    for (const [name, beat] of Object.entries(beats))
      if (!current.beats[name]) current.comings.set(name, { kind: 'came', at: now, beat });
    for (const [name, beat] of Object.entries(current.beats))
      if (!beats[name]) current.comings.set(name, { kind: 'left', at: now, beat });
  }
  current.beats = beats;
  for (const [name, { at }] of current.comings)
    if (now - at > FRESH_MS) current.comings.delete(name);
  return current.comings;
};
