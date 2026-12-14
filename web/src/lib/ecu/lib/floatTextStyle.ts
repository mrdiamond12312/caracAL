// vendored unchanged from enhance-comm-ui@560e66a src/lib/floatTextStyle.ts
/**
 * Combat floater tint + AL PIXI.Text style patch.
 * Tint table ported from Prism `textChrome.floatTextTint`.
 */

import { detectViewportProfile } from "./viewport";

/** Floater life — long enough to read the whole fountain arc. */
export const FLOAT_TEXT_LIFE_MS = 2000;
/** Status / burn column — slower read than thrown numbers. */
export const FLOAT_STATUS_LIFE_MS = 2800;

/** AL `d_text` named colors → 0xRRGGBB (expanded for Prism SCT). */
export function floatTextTint(color: string | undefined): number {
  const named: Record<string, number> = {
    /** Neutral damage (mob hits, unknown attacker). */
    damage: 0xf4f4f4,
    /** Stock hit path passes `color: "red"` for damage. */
    red: 0xc80000,
    hp: 0x00aa00,
    green: 0x00aa00,
    mp: 0x317188,
    heal: 0x00aa00,
    /** Vampiric self-heal — red so it never reads as a priest heal. */
    lifesteal: 0xe0303a,
    "+gold": 0xffd700,
    gold: 0xffd700,
    stun: 0xff9601,
    crit: 0xd32d51,
    evade: 0x808b94,
    freeze: 0x53c1ff,
    burn: 0xff8a1f,
    poison: 0x149414,
    burst: 0x2a8a9a,
    reflect: 0x6d62a2,
    sugar: 0xd64770,
    sneak: 0x2d9b41,
    elixir: 0xe06a63,
    supershot: 0x9b172e,
    quickpunch: 0x41338b,
    mentalburst: 0x4c9ae0,
    white: 0xffffff,
  };
  if (!color) return 0x4c4c4c;
  if (named[color] !== undefined) return named[color]!;
  if (color.startsWith("#") && (color.length === 7 || color.length === 4)) {
    if (color.length === 4) {
      const r = color[1];
      const g = color[2];
      const b = color[3];
      const n = Number.parseInt(r + r + g + g + b + b, 16);
      return Number.isFinite(n) ? n : 0x4c4c4c;
    }
    const n = Number.parseInt(color.slice(1), 16);
    return Number.isFinite(n) ? n : 0x4c4c4c;
  }
  return 0x4c4c4c;
}

export function tintToCssHex(tint: number): string {
  const n = tint >>> 0;
  const hex = n.toString(16).padStart(6, "0");
  return "#" + hex;
}

/**
 * Prefer IBM Plex Mono (Prism SCT face) when the browser has it;
 * otherwise fall back to the nameplate mono / pixel face.
 */
export function resolveCombatTextFontFamily(): string {
  const faces = [
    "IBM Plex Mono",
    "Consolas",
    "Menlo",
    "Monaco",
    "Courier New",
    "monospace",
  ];
  const fonts =
    typeof document !== "undefined"
      ? (document as Document & { fonts?: { check?: (f: string) => boolean } })
          .fonts
      : undefined;
  if (fonts && typeof fonts.check === "function") {
    for (let i = 0; i < faces.length; i++) {
      const face = faces[i];
      try {
        if (fonts.check('14px "' + face + '"') || fonts.check("14px " + face)) {
          return face;
        }
      } catch {
        /* ignore */
      }
    }
  }
  const profile =
    typeof window !== "undefined" ? detectViewportProfile() : "desktop";
  if (profile === "phone") {
    if (typeof window !== "undefined") {
      const sz = (window as Window & { SZ?: { font?: string } }).SZ;
      if (sz && typeof sz.font === "string" && sz.font.trim()) return sz.font;
    }
    return "pixel";
  }
  return faces[1] || "Consolas";
}

export type CombatTextStylePatch = {
  fontFamily: string;
  fontSize: number;
  fontWeight: string;
  /** Array = vertical gradient (PIXI.Text). */
  fill: string | string[];
  align: string;
  stroke: string;
  strokeThickness: number;
  dropShadow: boolean;
  dropShadowColor: string;
  dropShadowDistance: number;
  dropShadowBlur: number;
  dropShadowAlpha: number;
  dropShadowAngle: number;
  lineJoin: string;
  miterLimit?: number;
  fillGradientStops?: number[];
};

/** Mix a tint toward white (0…1) for the crit gradient highlight. */
function lightenTint(tint: number, amt: number): number {
  const ch = (shift: number) => {
    const c = (tint >> shift) & 0xff;
    return Math.round(c + (255 - c) * amt) << shift;
  };
  return ch(16) | ch(8) | ch(0);
}

/** Mix a tint toward black (0…1) — outline in the text's own hue. */
function darkenTint(tint: number, amt: number): number {
  const ch = (shift: number) =>
    Math.round(((tint >> shift) & 0xff) * (1 - amt)) << shift;
  return ch(16) | ch(8) | ch(0);
}

/** Bold floater style for stock AL PIXI.Text (v4/v5 stroke API). */
export function combatTextStylePatch(
  tint: number,
  fontSize = 14,
  crit = false,
): CombatTextStylePatch {
  const base = {
    fontFamily: resolveCombatTextFontFamily(),
    fontSize,
    fontWeight: "bold",
    fill: tintToCssHex(tint),
    align: "center",
    stroke: tintToCssHex(darkenTint(tint, 0.35)),
    strokeThickness: 3,
    lineJoin: "round",
    dropShadow: true,
    dropShadowColor: tintToCssHex(darkenTint(tint, 0.5)),
    dropShadowDistance: 1,
    dropShadowBlur: 0,
    dropShadowAlpha: 0.9,
    dropShadowAngle: Math.PI / 2,
  };
  if (!crit) return base;
  // Crit: thicker mitered stroke (sharp corners) + light-top gradient fill.
  return {
    ...base,
    fill: [tintToCssHex(lightenTint(tint, 0.55)), tintToCssHex(tint)],
    fillGradientStops: [0.15, 0.75],
    stroke: tintToCssHex(darkenTint(tint, 0.4)),
    strokeThickness: 5,
    lineJoin: "miter",
    miterLimit: 10,
    dropShadowDistance: 2,
  };
}
