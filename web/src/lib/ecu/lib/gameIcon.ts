// stand-in for enhance-comm-ui src/lib/gameIcon.ts: the two condition helpers the combat text uses, copied as they are
import { getG } from '../host/al';
import { canonicalAbilityId } from './abilityIds';

const PROMOTED_DEBUFF_KEYS = new Set(['stunned', 'deepfreezed', 'fingered', 'frozen', 'scared']);

export function isConditionDebuff(key: string): boolean {
  // live map only: the server's attack penalty is not a debuff worth a callout
  if (key === 'penalty_cd') return false;
  const gid = canonicalAbilityId(key);
  if (PROMOTED_DEBUFF_KEYS.has(key) || PROMOTED_DEBUFF_KEYS.has(gid)) {
    return true;
  }
  const G = getG();
  const def = G?.conditions?.[gid] || G?.conditions?.[key];
  return !!(def && def.debuff);
}

export function conditionDisplayName(key: string): string {
  const G = getG();
  const gid = canonicalAbilityId(key);
  const def = G?.conditions?.[gid] || G?.conditions?.[key];
  if (def && typeof def.name === 'string' && def.name) return def.name;
  return key;
}
