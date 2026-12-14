// vendored unchanged from enhance-comm-ui@560e66a src/lib/combatTextSynth.ts
/**
 * Hit fields stock never turns into `d_text` — ECU synthesizes SCT crumbs.
 *
 * Already covered by stock (do not duplicate):
 * - HP `damage` / `heal` / crit label / evade / miss / goldsteal / dreturn
 * - Guardian's Oath redirected HP (`disappearing_text` on the guardian)
 */

export type HitLike = {
  id?: unknown;
  hid?: unknown;
  evade?: unknown;
  miss?: unknown;
  avoid?: unknown;
  heal?: unknown;
  damage?: unknown;
  /** Hit tag — `"burn"` for G.conditions.burned ticks; skill key for attacks. */
  source?: unknown;
  /** Server flag for true AoE (cleave / shadowstrike) — not multishot. */
  aoe?: unknown;
  /** Per-attack id; splash hits share their primary's pid. */
  pid?: unknown;
  /** Explosion / blast secondary target. */
  splash?: unknown;
  mp_damage?: unknown;
  /** Aether Shield MP restore on the hit target. */
  mp_restored?: unknown;
  /** Guardian's Oath MP restore on the guardian. */
  guardian_mp?: unknown;
  guardian?: unknown;
  lifesteal?: unknown;
  manasteal?: unknown;
  shield_reaction?: unknown;
};

/**
 * Group key for the compact AoE pack total, or null when the hit never packs.
 * Server gives every attack (each 3shot/5shot arrow included) its own `pid`, and
 * explosion/blast splash reuses it — so one pid across 2+ targets is one AoE.
 * No pid: fall back to the attacker for `aoe` / `cleave` packets.
 */
export function aoePackKey(
  data: HitLike | null | undefined,
  opts: { cleave: boolean; splash: boolean } = { cleave: true, splash: true },
): string | null {
  if (!data || data.hid == null || data.hid === "") return null;
  const cleave = !!data.aoe || String(data.source ?? "") === "cleave";
  if (cleave && !opts.cleave) return null;
  if (data.splash && !opts.splash) return null;
  const hid = String(data.hid);
  // Server runs cleave / shadowstrike as one attack per mob (own pid each), so key by attacker.
  if (cleave) return hid;
  // A primary hit with packing off for its splash stays alone in its pid group → no pack.
  return data.pid != null && data.pid !== "" ? hid + ":" + String(data.pid) : null;
}

export type SyntheticFloater = {
  /** Entity id to parent the floater on. */
  targetId: string;
  text: string;
  /** SCT color key (`mp`, `heal`, …). */
  color: string;
  kind?: string;
};

function positiveInt(raw: unknown): number {
  const n = Math.abs(Number(raw));
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n);
}

function idString(raw: unknown): string {
  if (raw == null || raw === "") return "";
  return String(raw);
}

/**
 * Pure: map a socket `hit` into synthetic floaters.
 * Mana Shield absorb → blue `-N` on the target (Kaiechi suggestion).
 * Aether Shield / Oath MP restore → blue `+N` on the shielded / guardian.
 * Lifesteal / manasteal → green/blue `+N` on the attacker.
 */
export function syntheticFloatersFromHit(data: HitLike | null | undefined): SyntheticFloater[] {
  if (!data) return [];
  if (data.evade || data.miss || data.avoid) return [];
  // Heals are their own path; never invent MP crumbs from them.
  if (data.heal !== undefined && data.heal !== null) return [];

  const out: SyntheticFloater[] = [];
  const targetId = idString(data.id);
  const actorId = idString(data.hid);

  const mpDmg = positiveInt(data.mp_damage);
  if (targetId && mpDmg > 0) {
    out.push({
      targetId,
      text: "-" + mpDmg,
      color: "mp",
      kind: "status",
    });
  }

  const mpRestored = positiveInt(data.mp_restored);
  if (targetId && mpRestored > 0) {
    out.push({
      targetId,
      text: "+" + mpRestored,
      color: "mp",
      kind: "status",
    });
  }

  const guardianId = idString(data.guardian);
  const guardianMp = positiveInt(data.guardian_mp);
  if (guardianId && guardianMp > 0) {
    out.push({
      targetId: guardianId,
      text: "+" + guardianMp,
      color: "mp",
      kind: "status",
    });
  }

  const life = positiveInt(data.lifesteal);
  if (actorId && life > 0) {
    out.push({
      targetId: actorId,
      text: "+" + life,
      color: "lifesteal",
      kind: "lifesteal",
    });
  }

  const mana = positiveInt(data.manasteal);
  if (actorId && mana > 0) {
    out.push({
      targetId: actorId,
      text: "+" + mana,
      color: "mp",
      kind: "status",
    });
  }

  return out;
}
