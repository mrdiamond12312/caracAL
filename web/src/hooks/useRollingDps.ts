import { useRef } from 'react';

// enhance-comm-ui's Hit DPS window
const WINDOW_MS = 10_000;

type TSample = { at: number; name: string; damage: number };

/** Damage per second each character dealt over the last 10s, from the live hit feed */
export const useRollingDps = (hits: API.THit[]) => {
  const samples = useRef<TSample[]>([]);
  const lastSeq = useRef(0);
  for (const hit of hits) {
    // a character's own socket reports its own hits, that copy alone counts
    if (hit.seq > lastSeq.current && hit.hid === hit.by && hit.damage)
      samples.current.push({ at: hit.at, name: hit.by, damage: hit.damage });
    lastSeq.current = Math.max(lastSeq.current, hit.seq);
  }
  const cutoff = Date.now() - WINDOW_MS;
  samples.current = samples.current.filter((sample) => sample.at >= cutoff);
  const dps: Record<string, number> = {};
  for (const sample of samples.current)
    dps[sample.name] = (dps[sample.name] ?? 0) + sample.damage / (WINDOW_MS / 1000);
  return dps;
};
