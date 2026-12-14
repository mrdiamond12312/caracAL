// vendored unchanged from enhance-comm-ui@560e66a src/lib/floaterMerge.ts
/** Merge rapid same-target numeric floaters within this window (ms). */
export const FLOATER_MERGE_WINDOW_MS = 200;

/** Stock AL crit multiplier crumbs (`2X`, `2.25X`, `11.52X`, …). */
export function isCritMultiplierLabel(text: string | undefined): boolean {
  if (!text) return false;
  return /^\d+(\.\d+)?X$/i.test(text.trim());
}

/**
 * Monster aggro / disengage floaters from AL `game_response` target redirect.
 * Stock uses hex `#84A1D1` with no size — we embiggen + verticalUp these.
 */
export function isAggroCombatLabel(text: string | undefined): boolean {
  if (!text) return false;
  return /^(GRR+\.*|FFT+\.*|FRENZY!?|YAWNS\.*|HUH\?!?|EEP\.*)$/i.test(
    text.trim(),
  );
}

/** NameplateSCT miss lane — EVADE / MISS / RESIST / etc. */
export function isMissCombatLabel(text: string | undefined): boolean {
  if (!text) return false;
  return /^(EVADE|MISS|AVOID|OOPS|RESIST!?|DODGE|PARRY|BLOCKED?)$/i.test(
    text.trim(),
  );
}

/** Big skill / event shouts that should read like status, not digs. */
export function isShoutCombatLabel(text: string | undefined): boolean {
  if (!text) return false;
  return /^(OMG!+|BE GONE!|LEVEL UP!|REFLECT!)$/i.test(text.trim());
}

/** AL named colors that are status / CC / school callouts (not dig amounts). */
export function isStatusCombatColor(color: string | undefined): boolean {
  if (!color) return false;
  return (
    color === "stun" ||
    color === "freeze" ||
    color === "poison" ||
    color === "reflect" ||
    color === "evade" ||
    color === "burst" ||
    color === "elixir" ||
    color === "sneak" ||
    color === "supershot" ||
    color === "quickpunch" ||
    color === "mentalburst" ||
    color === "sugar"
  );
}

/**
 * NameplateSCT-ish motion lane for AL `d_text`.
 * Crits stay on a short L/R fan (not pure vertical).
 */
export type FloaterMotionLane =
  | "fountain"
  | "critFan"
  | "vertical"
  | "heal"
  | "diagonal";

export function resolveFloaterMotionLane(input: {
  color?: string;
  kind?: string;
  text?: string;
}): FloaterMotionLane {
  const text = input.text;
  const color = input.color;
  const kind = input.kind;
  if (
    isAggroCombatLabel(text) ||
    isMissCombatLabel(text) ||
    isShoutCombatLabel(text) ||
    isCritMultiplierLabel(text)
  ) {
    return "vertical";
  }
  // Blast / cleave totals glide diagonally up-and-out — no fall back through the pack.
  if (kind === "blast") return "diagonal";
  // Burn ticks rise in the head column with status callouts.
  if (kind === "burn" || color === "burn") return "vertical";
  if (isStatusCombatColor(color)) return "vertical";
  // HP heals / lifesteal arc like thrown numbers; MP keeps the straight rise.
  if (
    kind === "heal" ||
    kind === "lifesteal" ||
    color === "heal" ||
    color === "hp" ||
    color === "green"
  ) {
    return "fountain";
  }
  if (color === "mp") return "heal";
  if (
    kind === "crit" ||
    color === "crit" ||
    (text != null && / \d+(\.\d+)?X$/i.test(text))
  ) {
    return "critFan";
  }
  return "fountain";
}

/** Embiggen miss / aggro / status / shout callouts. */
export function isEmphaticCombatLabel(text: string | undefined): boolean {
  return (
    isAggroCombatLabel(text) ||
    isMissCombatLabel(text) ||
    isShoutCombatLabel(text)
  );
}

/**
 * Extract a signed amount from a live floater so rapid hits can keep merging.
 * Accepts `-12` / `+40` / `12`, already-merged `-180 (+38)`, and combined
 * crits `-288 2X`. Bare multiplier crumbs (`2X`) and `EVADE` stay discrete.
 */
export function parseMergeableFloater(
  text: string,
): { amount: number } | null {
  const trimmed = text.trim();
  if (!trimmed || isCritMultiplierLabel(trimmed)) return null;

  // `-180 (+38)` / `+55 (+15)` — total is the first number.
  const merged = trimmed.match(/^([+-]?)(\d+)\s*\(\+\d+\)$/);
  if (merged) {
    const sign = merged[1] === "-" ? -1 : 1;
    const n = Number(merged[2]);
    if (!Number.isFinite(n)) return null;
    return { amount: sign * n };
  }

  // `-288 2X` / `-1948 11.52X` — dig is mergeable; keep absorbing hits.
  const crit = trimmed.match(/^([+-]?)(\d+)\s+\d+(?:\.\d+)?X$/i);
  if (crit) {
    const sign = crit[1] === "-" ? -1 : 1;
    const n = Number(crit[2]);
    if (!Number.isFinite(n)) return null;
    return { amount: sign * n };
  }

  const m = trimmed.match(/^([+-]?)(\d+)$/);
  if (!m) return null;
  const sign = m[1] === "-" ? -1 : 1;
  const n = Number(m[2]);
  if (!Number.isFinite(n)) return null;
  return { amount: sign * n };
}

/** Damage + crit share one merge lane (farm packs). */
export function sameFloaterMergeLane(
  a: string | undefined,
  b: string | undefined,
): boolean {
  const lane = (c: string | undefined) => {
    if (!c) return "";
    if (c === "crit" || c === "red" || c === "damage") return "damage";
    return c;
  };
  return lane(a) === lane(b) && lane(a) !== "";
}

/**
 * `-total (+lastTick)` / `+total (+lastTick)`.
 * Single-hit totals omit the parenthetical.
 */
export function formatMergedFloater(total: number, last: number): string {
  const sign = total < 0 || (total === 0 && last < 0) ? "-" : "+";
  const absTotal = Math.abs(Math.round(total));
  const absLast = Math.abs(Math.round(last));
  if (absLast === absTotal) return `${sign}${absTotal}`;
  return `${sign}${absTotal} (+${absLast})`;
}

/** Burn detail line: `tick / intensity` (`85 / 1,200`). */
export function formatBurnFloater(tick: number, intensity: number): string {
  const n = (v: number) => Math.round(Math.abs(v)).toLocaleString("en-US");
  return `${n(tick)} / ${n(intensity)}`;
}

/** Pack-total headline: `12👾 -48,210` (count of mobs hit, then the total). */
export function formatBlastFloater(total: number, targets: number): string {
  const sign = total < 0 ? "-" : "";
  return `${targets}\u{1F47E} ${sign}${Math.abs(Math.round(total)).toLocaleString("en-US")}`;
}

/** AL-style combined crit crumb (one floater instead of dig + `2X`). */
export function formatCritFloater(damage: number, critLabel: string): string {
  return `-${Math.round(Math.abs(damage))} ${critLabel}`;
}

/**
 * Pair window for AL's separate crit label then damage `d_text` calls
 * (same `draw_trigger`, usually &lt;1ms apart).
 */
export const CRIT_PAIR_WINDOW_MS = 120;
