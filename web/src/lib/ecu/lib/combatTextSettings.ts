// vendored unchanged from enhance-comm-ui@560e66a src/lib/combatTextSettings.ts
/**
 * NameplateSCT-shaped combat text prefs (+ MSBT merge / event toggles).
 * Pure helpers — host reads these via getSettings().combatText.
 */

export type CombatTextBlastMode = "compact" | "explicit";
/** AoE total motion: diagonal away from attacker's facing, diagonal alternating, or classic arc. */
export type CombatTextBlastMotion = "away" | "alternate" | "arc" | "pinned";

export type CombatTextPrefs = {
  /** Base PIXI font size before text_quality (NameplateSCT formatting.size). */
  baseSize: number;
  /** Global floater alpha 0–1. */
  alpha: number;
  /** Dim non-focus targets (NameplateSCT off-target appearance). */
  offTargetEnabled: boolean;
  /** Size multiplier for off-target floaters. */
  offTargetSize: number;
  /** Extra alpha multiplier for off-target floaters. */
  offTargetAlpha: number;
  /** Embiggen crit crumbs (NameplateSCT sizing.crits). */
  embiggenCrits: boolean;
  /** Crit size multiplier when embiggenCrits is on (NameplateSCT critsScale). */
  critsScale: number;
  /**
   * Shrink low hits vs running average (NameplateSCT smallHits scale).
   * Merge already collapses rapid same-target spam — this is magnitude only.
   */
  smallHitsScale: number;
  /** Hard hide below this absolute amount (0 = off). */
  hideHitsThreshold: number;
  /** Rapid same-target merge window (MSBT spam / Prism merge). */
  mergeWindowMs: number;
  /**
   * Merge damage across packed neighbours (Mik-ish). Off = NameplateSCT-like
   * per-entity floaters with fountain spread only.
   */
  clumpMerge: boolean;
  /**
   * AoE packs. compact: one blast total over the pack, no per-mob numbers.
   * explicit: per-mob numbers (still merged within the window), no blast total.
   */
  blastMode: CombatTextBlastMode;
  /** Compact packs include cleave / shadowstrike (server aoe). */
  packCleave: boolean;
  /** Compact packs include explosion / blast splash (one pack per attack). */
  packSplash: boolean;
  /** Mobs one attack must hit before it packs. */
  packMinTargets: number;
  blastMotion: CombatTextBlastMotion;
  /** Debuff icons under the feet (pop the name once, icon until it wears off). */
  effectIcons: boolean;
  /** Burn: running total under the feet + finale. Off = plain burn ticks. */
  burnFootLabel: boolean;
  /** Source icons (💉 🏹 🧪) and ✦ sparkles on heals. */
  healIcons: boolean;
  /** Opacity of the `2X` watermark behind crit numbers (0 = off). */
  critBackdropAlpha: number;
  /** Party damage in the attacker's class colour; off = stock white. */
  classColors: boolean;
  showDamage: boolean;
  showHeal: boolean;
  showMp: boolean;
};

/**
 * Reference size for relative scale math (pre-knob ECU floater fontSize).
 * Kept separate from shipped defaults so AoE defaults can shrink baseSize
 * without rewriting every scale formula.
 */
export const COMBAT_TEXT_BASE_SIZE_REF = 14;

/**
 * Default for AoE packs: wider fountain only. Clump merge is opt-in
 * (Settings → Drawings) for true same-tile stacks.
 */
export const COMBAT_TEXT_PREFS_CURRENT: CombatTextPrefs = {
  baseSize: 10,
  alpha: 0.85,
  offTargetEnabled: false,
  offTargetSize: 0.65,
  offTargetAlpha: 0.55,
  embiggenCrits: true,
  critsScale: 1.4,
  smallHitsScale: 0.55,
  hideHitsThreshold: 0,
  mergeWindowMs: 340,
  clumpMerge: false,
  blastMode: "compact",
  packCleave: true,
  packSplash: true,
  packMinTargets: 2,
  blastMotion: "away",
  effectIcons: true,
  burnFootLabel: true,
  healIcons: true,
  critBackdropAlpha: 0.36,
  classColors: true,
  showDamage: true,
  showHeal: true,
  showMp: true,
};

/** Dense — smaller type, longer merge; clump merge still opt-in. */
export const COMBAT_TEXT_PREFS_QUIET_FARM: CombatTextPrefs = {
  baseSize: 9,
  alpha: 0.75,
  offTargetEnabled: false,
  offTargetSize: 0.55,
  offTargetAlpha: 0.45,
  embiggenCrits: true,
  critsScale: 1.35,
  smallHitsScale: 0.5,
  hideHitsThreshold: 0,
  mergeWindowMs: 400,
  clumpMerge: false,
  blastMode: "compact",
  packCleave: true,
  packSplash: true,
  packMinTargets: 2,
  blastMotion: "away",
  effectIcons: true,
  burnFootLabel: true,
  healIcons: true,
  critBackdropAlpha: 0.36,
  classColors: true,
  showDamage: true,
  showHeal: true,
  showMp: true,
};

/**
 * World-space radius for opt-in clump merge: same-tile stacks only
 * (~half a character width). Wider packs stay per-entity fountain.
 */
export const COMBAT_TEXT_CLUMP_MERGE_RADIUS = 16;

function clamp(n: number, lo: number, hi: number): number {
  if (!Number.isFinite(n)) return lo;
  return Math.min(hi, Math.max(lo, n));
}

export function normalizeCombatTextPrefs(
  raw: unknown,
): CombatTextPrefs {
  const d = COMBAT_TEXT_PREFS_CURRENT;
  if (!raw || typeof raw !== "object") return { ...d };
  const o = raw as Record<string, unknown>;
  // Legacy smallHitsMode "hide" with no useful scale → treat as full shrink.
  let smallHitsScale = Number(o.smallHitsScale);
  if (!Number.isFinite(smallHitsScale)) smallHitsScale = d.smallHitsScale;
  if (o.smallHitsMode === "hide" && !(Number(o.smallHitsScale) > 0)) {
    smallHitsScale = 0.33;
  }
  return {
    baseSize: clamp(Number(o.baseSize), 8, 28),
    alpha: clamp(Number(o.alpha), 0.2, 1),
    offTargetEnabled: o.offTargetEnabled === true,
    offTargetSize: clamp(Number(o.offTargetSize), 0.3, 1),
    offTargetAlpha: clamp(Number(o.offTargetAlpha), 0.2, 1),
    embiggenCrits: o.embiggenCrits !== false,
    critsScale: clamp(Number(o.critsScale), 1, 2.5),
    smallHitsScale: clamp(smallHitsScale, 0.33, 1),
    hideHitsThreshold: clamp(Number(o.hideHitsThreshold), 0, 100000),
    mergeWindowMs: Math.round(clamp(Number(o.mergeWindowMs), 80, 500)),
    clumpMerge: o.clumpMerge === true,
    blastMode: o.blastMode === "explicit" ? "explicit" : "compact",
    packCleave: o.packCleave !== false,
    packSplash: o.packSplash !== false,
    packMinTargets: Math.round(
      clamp(o.packMinTargets == null ? d.packMinTargets : Number(o.packMinTargets), 2, 5),
    ),
    blastMotion:
      o.blastMotion === "alternate" || o.blastMotion === "arc" || o.blastMotion === "pinned"
        ? o.blastMotion
        : "away",
    effectIcons: o.effectIcons !== false,
    burnFootLabel: o.burnFootLabel !== false,
    healIcons: o.healIcons !== false,
    critBackdropAlpha: clamp(
      o.critBackdropAlpha == null ? d.critBackdropAlpha : Number(o.critBackdropAlpha),
      0,
      0.8,
    ),
    classColors: o.classColors !== false,
    showDamage: o.showDamage !== false,
    showHeal: o.showHeal !== false,
    showMp: o.showMp !== false,
  };
}

/** NameplateSCT-ish: amount below half the running average counts as small. */
export const COMBAT_TEXT_SMALL_HIT_AVG_MULT = 0.5;

export type CombatTextAvgState = {
  avg: number;
  n: number;
  atMs: number;
};

export function pushCombatTextAvg(
  state: CombatTextAvgState,
  amount: number,
  nowMs: number,
  expiryMs = 5000,
): CombatTextAvgState {
  if (!state.atMs || nowMs - state.atMs > expiryMs) {
    return { avg: amount, n: 1, atMs: nowMs };
  }
  const n = state.n + 1;
  return {
    avg: (state.avg * state.n + amount) / n,
    n,
    atMs: nowMs,
  };
}

export function isCombatTextSmallHit(
  amount: number,
  avg: number,
  crit: boolean,
): boolean {
  if (!(avg > 0) || !(amount > 0)) return false;
  if (crit) return amount / 2 < COMBAT_TEXT_SMALL_HIT_AVG_MULT * avg;
  return amount < COMBAT_TEXT_SMALL_HIT_AVG_MULT * avg;
}

/**
 * Size vs the target's recent hit average — not absolute dig size.
 * A 40k "normal" on a high-level farm reads like a 400 on a low-level one.
 * Cold avg (0) → neutral 1 so the first crumbs don't explode.
 */
export function magnitudeScaleFromAvg(amount: number, avg: number): number {
  if (!(amount > 0)) return 1;
  if (!(avg > 0)) return 1;
  const r = amount / avg;
  if (r < 0.25) return 0.78;
  if (r < 0.5) return 0.88;
  if (r < 0.75) return 0.94;
  if (r < 1.2) return 1;
  if (r < 1.7) return 1.08;
  if (r < 2.4) return 1.14;
  if (r < 3.5) return 1.2;
  return 1.26;
}
