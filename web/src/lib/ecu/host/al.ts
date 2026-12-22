// stand-in for enhance-comm-ui src/host/al.ts: only what the combat text reads, from the live map's fake client
import type { EntityLike } from './globals';

type TEntityLike = { id?: unknown; dead?: boolean; [key: string]: unknown };

export function getG(): typeof G {
  return G;
}

/** Same lookup as the original: live entity first, a dead one only if nothing else matches */
export function findEntityById(id: string | number | null | undefined): TEntityLike | undefined {
  if (id == null || id === '') return undefined;
  const tid = String(id);
  const raw = (window as { entities?: Record<string, TEntityLike> }).entities;
  if (!raw) return undefined;
  let deadMatch: TEntityLike | undefined;
  for (const ent of Object.values(raw)) {
    if (!ent || String(ent.id) !== tid) continue;
    if (!ent.dead) return ent;
    deadMatch = ent;
  }
  return deadMatch;
}

/** The page watches several characters, so none is "you" */
export function getCharacter(): EntityLike | undefined {
  return undefined;
}
