// vendored unchanged from enhance-comm-ui@560e66a src/lib/floatTextMotion.ts
/**
 * Pure SCT motion helpers (NameplateSCT / modern damage-number juice).
 * Ported from Prism `packages/renderer/src/floatTextMotion.ts`.
 * Renderer applies these on top of AL `d_text` intent.
 */

import { magnitudeScaleFromAvg } from "./combatTextSettings";

/** End rise above the entity head — keep short so arcs stay near the body. */
export const FLOAT_RISE_WORLD = 34;
/** Wider scatter so packed AoE floaters don't sit on one pixel. */
export const FLOAT_JITTER_RANGE = 28;
export const FLOAT_POP_MS = 140;
export const FLOAT_POP_PEAK = 1.28;
/** Hold full opacity until this life fraction, then fade (while still drifting). */
export const FLOAT_FADE_START = 0.72;

/** Cubic ease-out for rise (reads heavier than linear). */
export function floatEaseOutCubic(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return 1 - (1 - u) ** 3;
}

/** Smooth fountain travel — not front-loaded like ease-out alone. */
export function floatEaseInOutCubic(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  if (u < 0.5) return 4 * u * u * u;
  return 1 - (-2 * u + 2) ** 3 / 2;
}

/** Gentler than cubic — keeps mid-life near mid-path. */
export function floatEaseInOutQuad(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  if (u < 0.5) return 2 * u * u;
  return 1 - (-2 * u + 2) ** 2 / 2;
}

/** Fast launch, soft settle — milder than cubic so the end doesn't race. */
export function floatEaseOutQuad(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return 1 - (1 - u) * (1 - u);
}

/** Two-stage alpha: readable longer, then a clean exit. */
export function floatAlpha(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  if (u < FLOAT_FADE_START) return 1;
  return Math.max(0, 1 - (u - FLOAT_FADE_START) / (1 - FLOAT_FADE_START));
}

/** Crit pop: bigger and a touch longer (Genshin crit "slam"). */
export const FLOAT_CRIT_POP_MS = 200;
export const FLOAT_CRIT_POP_PEAK = 1.5;

/**
 * Genshin-style spawn punch: snap up to peak, then settle with a small
 * undershoot so the number "lands" instead of linearly deflating.
 */
export function floatPopScale(ageMs: number, crit = false): number {
  const dur = crit ? FLOAT_CRIT_POP_MS : FLOAT_POP_MS;
  const peak = crit ? FLOAT_CRIT_POP_PEAK : FLOAT_POP_PEAK;
  if (ageMs <= 0 || ageMs >= dur) return 1;
  const p = ageMs / dur;
  if (p < 0.3) return 1 + (peak - 1) * floatEaseOutQuad(p / 0.3);
  const v = (p - 0.3) / 0.7;
  return 1 + (peak - 1) * (1 - v) ** 3 - 0.06 * Math.sin(Math.PI * v);
}

/** Numbers shrink a little while fading out (Genshin exit). */
export function floatExitScale(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  if (u <= FLOAT_FADE_START) return 1;
  return 1 - 0.25 * ((u - FLOAT_FADE_START) / (1 - FLOAT_FADE_START));
}

/** Stable horizontal scatter from floater id (−range…+range). */
export function floatJitterX(id: string, range = FLOAT_JITTER_RANGE): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const span = range * 2 + 1;
  return ((h >>> 0) % span) - range;
}

/** Parse a signed dig / heal amount from floater text; 0 if none. */
export function parseMagnitudeAmount(text: string | undefined): number {
  if (!text) return 0;
  const trimmed = text.trim();
  if (/^\d+(\.\d+)?X$/i.test(trimmed)) return 0;
  const m = trimmed.match(/(\d+(?:\.\d+)?)/);
  if (!m) return 0;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Bigger hits read bigger relative to the target's recent average.
 * Absolute dig size alone made high-level farms all-large.
 * Skips multiplier labels (`2X`) and non-numeric crumbs (`EVADE`).
 */
export function magnitudeScaleFromText(
  text: string | undefined,
  avg = 0,
): number {
  return magnitudeScaleFromAvg(parseMagnitudeAmount(text), avg);
}

/**
 * Crit / importance × magnitude. Explicit `scale` is the importance base;
 * magnitude soft-scales vs recent hit average when provided.
 */
export function resolveFloatScale(input: {
  scale?: number;
  kind?: string;
  color?: string;
  text?: string;
  /** Miss / aggro / status / shout callout (vertical + embiggen). */
  status?: boolean;
  /** Recent damage average for this target (0 = cold / neutral). */
  avg?: number;
  /**
   * Explicit amount for relative magnitude (e.g. burn intensity).
   * When set, overrides parsing `text`.
   */
  magnitudeAmount?: number;
}): number {
  let importance = 1;
  if (typeof input.scale === "number" && input.scale > 0) {
    importance = input.scale;
  } else if (input.kind === "crit") {
    importance = 1.6;
  } else if (input.color === "crit") {
    importance = 1.55;
  } else if (
    input.status ||
    input.kind === "status" ||
    input.kind === "aggro" ||
    input.kind === "miss"
  ) {
    // EVADE / GRR / RESIST / stun / shouts — bigger than digs.
    importance = 1.65;
  } else if (input.color === "stun" && input.text && /X$/i.test(input.text)) {
    importance = 1.45;
  } else if (input.color === "stun") {
    importance = 1.35;
  } else if (input.color === "burst" || input.color === "poison") {
    importance = 1.25;
  } else if (input.color === "burn" || input.kind === "burn") {
    // Mild bump so burn ticks read as DoT, not white-hit twins.
    importance = 1.12;
  }
  const avg = typeof input.avg === "number" && input.avg > 0 ? input.avg : 0;
  if (typeof input.magnitudeAmount === "number" && input.magnitudeAmount > 0) {
    return importance * magnitudeScaleFromAvg(input.magnitudeAmount, avg);
  }
  return importance * magnitudeScaleFromText(input.text, avg);
}

export function floatRiseOffset(t: number, riseWorld = FLOAT_RISE_WORLD): number {
  return floatEaseOutCubic(t) * riseWorld;
}

/**
 * NameplateSCT fountain: alternate L/R, linear X, Y parabola (up then fall).
 * Crits get a short L/R fan. Packs widen normal arcs.
 * (Mik's SCT is mostly straight scroll lanes — fountain is the NameplateSCT feel.)
 */
export const FLOAT_ARC_X_MIN = 40;
export const FLOAT_ARC_X_MAX = 90;
/** Crits: narrow L/R fan — mainly up, enough to unstack the column. */
export const FLOAT_CRIT_ARC_X_MIN = 10;
export const FLOAT_CRIT_ARC_X_MAX = 22;
/** NameplateSCT ANIMATION_ARC_Y_TOP_* (world units). */
export const FLOAT_ARC_TOP_MIN = 14;
export const FLOAT_ARC_TOP_MAX = 36;
/** NameplateSCT ANIMATION_ARC_Y_BOTTOM_* as negative end rise. */
export const FLOAT_ARC_BOTTOM_MIN = 8;
export const FLOAT_ARC_BOTTOM_MAX = 28;
/** World radius for “other targets nearby” (arc widen + pack Y). */
export const FLOAT_ARC_CROWD_RADIUS = 64;
/** Local Y gap between packed targets so their numbers don't share one column. */
export const FLOAT_PACK_Y_GAP = 12;

/**
 * NameplateSCT fountain Y anchors (rise space: +up).
 * Mid peaking at `arcTop`, ending at `arcBottom` (usually below spawn).
 */
export type FloatArcShape = {
  arcTop: number;
  arcBottom: number;
  /** Straight eased glide to (arcXDist, arcTop) — no apex, no fall. */
  diagonal?: boolean;
};

/** NameplateSCT-style alternating left/right. */
let arcDirection: 1 | -1 = 1;

/** Test / harness reset. */
export function __resetFloatArcDirectionForTests(): void {
  arcDirection = 1;
}

/**
 * Widen only from nearby *other* targets — not your own live crumbs.
 * 0–1 neighbours → base arc; packs push the outer end target out.
 */
export function floatDensityArcMul(nearbyTargets: number): number {
  if (nearbyTargets >= 12) return 2.1;
  if (nearbyTargets >= 8) return 1.75;
  if (nearbyTargets >= 5) return 1.45;
  if (nearbyTargets >= 3) return 1.25;
  if (nearbyTargets >= 2) return 1.12;
  return 1;
}

export type FloatMotionLane =
  | "fountain"
  | "critFan"
  | "vertical"
  | "heal"
  | "diagonal";

/**
 * Next fountain end X (signed).
 * Vertical → 0. Heal → soft L/R so +HP doesn't stack on digs. Crit fan → short L/R.
 * Else density fountain.
 */
export function nextFloatArcXDist(opts?: {
  lane?: FloatMotionLane;
  /** @deprecated prefer `lane: "critFan"` */
  crit?: boolean;
  /** @deprecated prefer `lane: "vertical"` */
  vertical?: boolean;
  /** Other mobs in the farm blob (not self floaters). */
  crowd?: number;
  /** Optional explicit density multiplier (defaults from `crowd`). */
  density?: number;
}): number {
  const lane =
    opts?.lane ||
    (opts?.vertical ? "vertical" : opts?.crit ? "critFan" : "fountain");
  if (lane === "vertical") return 0;
  const side = arcDirection;
  arcDirection = arcDirection === 1 ? -1 : 1;
  if (lane === "diagonal") return Math.round(side * (28 + Math.random() * 12));
  if (lane === "heal") {
    // Narrow drift — shorter heal rise still needs horizontal room from digs.
    return Math.round(side * (10 + Math.random() * 8));
  }
  if (lane === "critFan") {
    const dist =
      FLOAT_CRIT_ARC_X_MIN +
      Math.random() * (FLOAT_CRIT_ARC_X_MAX - FLOAT_CRIT_ARC_X_MIN);
    return Math.round(side * dist);
  }
  const crowd =
    typeof opts?.crowd === "number" && opts.crowd > 0 ? opts.crowd : 0;
  const density =
    typeof opts?.density === "number" && opts.density > 0
      ? opts.density
      : floatDensityArcMul(crowd);
  const min = FLOAT_ARC_X_MIN;
  const max = Math.max(min + 1, Math.round(FLOAT_ARC_X_MAX * density));
  const dist = min + Math.random() * (max - min);
  return Math.round(side * dist);
}

/**
 * Random NameplateSCT Y anchors by lane.
 * Vertical/status: tall rise. Heal: shorter classic rise. Crit: mild fountain.
 */
export function nextFloatArcShape(opts?: {
  lane?: FloatMotionLane;
  /** @deprecated prefer `lane` */
  crit?: boolean;
  /** @deprecated prefer `lane` */
  vertical?: boolean;
}): FloatArcShape {
  const lane =
    opts?.lane ||
    (opts?.vertical ? "vertical" : opts?.crit ? "critFan" : "fountain");
  if (lane === "vertical") {
    return {
      arcTop: Math.round(42 + Math.random() * 14),
      arcBottom: 0,
    };
  }
  if (lane === "diagonal") {
    return { arcTop: Math.round(38 + Math.random() * 10), arcBottom: 0, diagonal: true };
  }
  if (lane === "heal") {
    return {
      arcTop: Math.round(26 + Math.random() * 10),
      arcBottom: 0,
    };
  }
  if (lane === "critFan") {
    return {
      arcTop: Math.round(20 + Math.random() * 16),
      arcBottom: -Math.round(4 + Math.random() * 10),
    };
  }
  return {
    arcTop: Math.round(
      FLOAT_ARC_TOP_MIN +
        Math.random() * (FLOAT_ARC_TOP_MAX - FLOAT_ARC_TOP_MIN),
    ),
    arcBottom: -Math.round(
      FLOAT_ARC_BOTTOM_MIN +
        Math.random() * (FLOAT_ARC_BOTTOM_MAX - FLOAT_ARC_BOTTOM_MIN),
    ),
  };
}

/**
 * Vertical band for a target inside a packed group (sorted by world Y, then id).
 * index 0..(n-1) → centered offsets so each mob's SCT aligns on its own row.
 */
export function floatPackYOffset(index: number, packSize: number, gap = FLOAT_PACK_Y_GAP): number {
  if (packSize <= 1) return 0;
  const mid = (packSize - 1) / 2;
  return Math.round((index - mid) * gap);
}

/** Ease-out lateral only (kept for tests / simple callers). */
export function floatArcOffsetX(t: number, arcXDist: number): number {
  return floatEaseOutCubic(t) * arcXDist;
}

/** Life fraction where a thrown number reaches its apex. */
export const FLOAT_APEX_T = 0.22;

/**
 * Path by lane:
 * - straight (`arcXDist === 0`): cubic ease-out rise to `arcTop` — quick
 *   launch off the head, slow drift at the top (status / aggro / burn)
 * - thrown number (Genshin-ish): quick decelerating hop to `arcTop` by
 *   FLOAT_APEX_T, then gravity fall (accelerating from rest) to `arcBottom`.
 *   X has drag: most lateral travel happens early, so the fall reads as a drop.
 * `t` is life fraction (0…1). Positive `rise` is up (AL subtracts from followY).
 */
export function floatFountainOffset(
  t: number,
  arcXDist: number,
  shape?: FloatArcShape,
): { x: number; rise: number } {
  const progress = Math.min(1, Math.max(0, t));
  const yTop = shape?.arcTop ?? FLOAT_ARC_TOP_MIN + 8;
  if (shape?.diagonal) {
    const e = floatEaseOutCubic(progress);
    return { x: e * arcXDist, rise: e * yTop };
  }
  if (!arcXDist) {
    return {
      x: 0,
      rise: floatEaseOutCubic(progress) * yTop,
    };
  }
  const yBottom = shape?.arcBottom ?? -FLOAT_ARC_BOTTOM_MIN;
  // Both phases have zero vertical speed at the apex → smooth hang.
  const rise =
    progress < FLOAT_APEX_T
      ? yTop * floatEaseOutQuad(progress / FLOAT_APEX_T)
      : yTop +
        (yBottom - yTop) * ((progress - FLOAT_APEX_T) / (1 - FLOAT_APEX_T)) ** 2;
  return {
    x: floatEaseOutQuad(progress) * arcXDist,
    rise,
  };
}

/**
 * Map floater life fraction → fountain progress.
 * Full-life travel so crumbs don't park at the end then vanish.
 */
export function floatMotionProgress(lifeT: number): number {
  return Math.min(1, Math.max(0, lifeT));
}

/**
 * Soft life bump on merge — never rewind past current fountain progress.
 * Only pulls age back when already in the fade window so the total stays readable.
 */
export function bumpFloaterBornAtOnMerge(
  bornAt: number,
  nowMs: number,
  lifeMs: number,
  fadeStart = FLOAT_FADE_START,
): number {
  const age = nowMs - bornAt;
  if (!(lifeMs > 0) || age <= 0) return bornAt;
  const softAge = lifeMs * fadeStart;
  if (age <= softAge) return bornAt;
  return nowMs - softAge;
}

