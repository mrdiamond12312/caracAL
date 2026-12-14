// vendored unchanged from enhance-comm-ui@560e66a src/host/combatText.ts
// @ts-nocheck -- unchanged copy, checked by its own repo; this project's stricter tsconfig flags line ~2110
/**
 * Prism-style scrolling combat text on stock AL `d_text`.
 *
 * Live /comm hits go through map-parented `d_text` (not `d_text_new`).
 * When enabled we spawn entity-parented floaters with modern juice
 * (rise ease, spawn pop, magnitude scale, two-stage fade)
 * plus Prism SCT noise control: rapid same-target merge and combined crits.
 */

import { findEntityById } from "./al";
import { isPlayerClass, resolveClassColor } from "../lib/colors";
import { getSettings, patchSettings } from "../lib/settings";
import {
  aoePackKey,
  syntheticFloatersFromHit,
  type HitLike,
} from "../lib/combatTextSynth";
import {
  COMBAT_TEXT_BASE_SIZE_REF,
  COMBAT_TEXT_CLUMP_MERGE_RADIUS,
  COMBAT_TEXT_PREFS_CURRENT,
  isCombatTextSmallHit,
  normalizeCombatTextPrefs,
  pushCombatTextAvg,
  type CombatTextAvgState,
  type CombatTextPrefs,
} from "../lib/combatTextSettings";
import {
  FLOAT_ARC_CROWD_RADIUS,
  bumpFloaterBornAtOnMerge,
  floatAlpha,
  floatExitScale,
  floatFountainOffset,
  floatJitterX,
  floatMotionProgress,
  floatPackYOffset,
  floatPopScale,
  nextFloatArcShape,
  nextFloatArcXDist,
  resolveFloatScale,
  type FloatArcShape,
} from "../lib/floatTextMotion";
import {
  CRIT_PAIR_WINDOW_MS,
  FLOATER_MERGE_WINDOW_MS,
  formatBlastFloater,
  formatBurnFloater,
  formatMergedFloater,
  isCritMultiplierLabel,
  isEmphaticCombatLabel,
  isMissCombatLabel,
  isStatusCombatColor,
  parseMergeableFloater,
  resolveFloaterMotionLane,
  sameFloaterMergeLane,
} from "../lib/floaterMerge";
import {
  FLOAT_STATUS_LIFE_MS,
  FLOAT_TEXT_LIFE_MS,
  combatTextStylePatch,
  floatTextTint,
} from "../lib/floatTextStyle";
import { conditionDisplayName, isConditionDebuff } from "../lib/gameIcon";

export type DTextArgs = {
  color?: string;
  size?: string | number;
  y?: number;
  offset?: number;
  s?: string;
  dont_animate?: boolean;
  parent?: { addChild?: (c: unknown) => void };
  from?: unknown;
  scale?: number;
  kind?: string;
};

type FloaterMeta = {
  id: string;
  bornAt: number;
  /** Status / burn column lives longer than thrown numbers. */
  lifeMs: number;
  followX: number;
  followY: number;
  jitterX: number;
  /** NameplateSCT-style lateral arc distance (signed). */
  arcXDist: number;
  /** NameplateSCT fountain Y anchors (peak + fall-back). */
  arcShape: FloatArcShape;
  /** First merge time — drives the one-time x1.5 grow. */
  mergedAt?: number;
  /** Count-up from the shown total to the merged total. */
  count?: { from: number; to: number; last: number; startMs: number };
  baseScale: number;
  qualityScale: number;
  /** Resolved SCT color key (`damage`, `crit`, hex, …). */
  color?: string;
  /** Running signed total for rapid-hit merge (Prism EffectRuntime). */
  mergeAmount?: number;
  /** Extra alpha from prefs / off-target (baked at spawn). */
  alphaMul: number;
  /** Crit number — bigger pop. */
  crit?: boolean;
  /** Thrown number (fountain / critFan) — shrinks on exit. */
  thrown?: boolean;
  /** Source glyph kept across merges. */
  icon?: string;
  /** Miss / evade: pops in place with a short sideways shake. */
  shake?: boolean;
  /** Pack-total headline: targets hit by one blast. */
  blastCount?: number;
  /** Blast total already switched to crit chrome. */
  critStyled?: boolean;
  /** Lives on the map (pinned where it spawned) rather than riding the entity. */
  pinned?: boolean;
  /** Status text: re-anchor to this entity's head every frame (map space). */
  anchor?: { entity: EntityLike; localY: number };
  /** Big faint `2X` drawn behind a crit number, synced to its motion. */
  critBg?: { text: FloaterText; lift: number };
  /** Landed by / on behalf of the observed character — styled to pop. */
  mine?: boolean;
  /** Twinkling sparkle children (priest / ranger heals). */
  sparkles?: { text: FloaterText; phase: number }[];
};

type PendingCrit = {
  label: string;
  atMs: number;
  args?: DTextArgs;
  flushId: number;
};

type FloaterText = {
  text?: string;
  x: number;
  y: number;
  alpha: number;
  rotation?: number;
  visible?: boolean;
  scale?:
    | { x?: number; y?: number; set?: (x: number, y: number) => void }
    | { x: number; y: number };
  style?: Record<string, unknown> | null;
  anchor?: { set?: (x: number, y: number) => void };
  parentGroup?: unknown;
  displayGroup?: unknown;
  type?: string;
  last_fade?: Date;
  anim_time?: number;
  disp_m?: number;
  roundPixels?: boolean;
  /** PIXI v5+ / pixi-layers: bigger draws on top. */
  zIndex?: number;
  /** pixi-layers (v4): bigger draws behind. */
  zOrder?: number;
  updateText?: () => void;
  destroy?: (opts?: { children?: boolean; texture?: boolean; baseTexture?: boolean }) => void;
  addChild?: (c: FloaterText) => void;
  getLocalBounds?: () => { height: number };
  parent?: { removeChild?: (c: FloaterText) => void } | null;
  __ecuCombat?: FloaterMeta;
};

type EntityLike = {
  id?: unknown;
  name?: unknown;
  texts?: FloaterText[];
  addChild?: (c: FloaterText) => void;
  _destroyed?: boolean;
  name_tag?: unknown;
  hp_bar?: unknown;
  mscale?: number;
  aheight?: number;
  height?: number;
  type?: string;
  real_x?: number;
  real_y?: number;
  x?: number;
  y?: number;
  /** Live conditions — burn intensity at `s.burned.intensity`. */
  s?: Record<string, { intensity?: number; ms?: number } | undefined>;
};

type DTextFn = (message: string, x: unknown, y?: unknown, args?: DTextArgs) => void;
type DTextNewFn = (message: string, entity: EntityLike, args?: DTextArgs) => void;
type StepDTextsFn = (entity: EntityLike, add?: number) => void;

type CombatTextHost = Window & {
  d_text?: DTextFn;
  d_text_new?: DTextNewFn;
  step_d_texts?: StepDTextsFn;
  remove_sprite?: (sprite: FloaterText) => void;
  get_x?: (sprite: EntityLike) => number;
  get_y?: (sprite: EntityLike) => number;
  get_height?: (sprite: EntityLike) => number;
  sfx?: (name: string, x?: number, y?: number) => void;
  start_filter?: (sprite: FloaterText, fx: string) => void;
  draw_trigger?: (fn: () => void) => void;
  socket?: {
    on?: (event: string, fn: (data: HitLike) => void) => void;
    off?: (event: string, fn: (data: HitLike) => void) => void;
  };
  PIXI?: {
    Text?: new (text: string, style?: Record<string, unknown>) => FloaterText;
    Point?: new (x: number, y: number) => { x: number; y: number };
  };
  SZ?: { font?: string; normal?: number; [k: string]: unknown };
  text_quality?: number;
  text_layer?: unknown;
  use_layers?: boolean;
  map?: { addChild?: (c: FloaterText) => void };
  paused?: boolean;
  no_graphics?: boolean;
  mode?: { dom_tests_pixi?: number; use_new_d_texts?: boolean };
  colors?: Record<string, string>;
  character?: { target?: unknown; id?: unknown };
  pixel_fonts?: {
    defer?: (message: string, again: () => void) => boolean;
  };
  __ecuCombatTextInstalled?: boolean;
  __ecuCombatText?: EcuCombatTextApi;
  __ecuDTextStock?: DTextFn;
  __ecuDTextNewStock?: DTextNewFn;
  __ecuStepDTextsStock?: StepDTextsFn;
  entities?: Record<string, EntityLike> | EntityLike[];
};

/** Overlay / verify harness drives ECU SCT through this (not a parallel sim). */
export type EcuCombatTextApi = {
  installed: boolean;
  getPrefs: () => CombatTextPrefs;
  patchPrefs: (partial: Partial<CombatTextPrefs>) => CombatTextPrefs;
  setEnabled: (on: boolean) => void;
  setFocusTarget: (id: string | null) => void;
  ensureEntity: (id: string, x?: number, y?: number) => EntityLike | null;
  float: (text: string, targetId: string, args?: DTextArgs) => void;
};

let installed = false;
let stockDText: DTextFn | null = null;
let stockDTextNew: DTextNewFn | null = null;
let stockStepDTexts: StepDTextsFn | null = null;
let pollId: number | null = null;
let reassertId: number | null = null;
let floaterSeq = 0;
const orphanFloaters = new Set<FloaterText>();
let orphanRaf = 0;
/** AL emits crit label then damage in the same draw_trigger — pair them. */
const pendingCritByEntity = new WeakMap<object, PendingCrit>();
let pendingCritFlushSeq = 0;
/** Socket our `hit` listener is on — character switch replaces `window.socket`. */
let hitSynthSocket: unknown = null;
let socketPollId: number | null = null;
/** Fallback avg for map-space crumbs (no entity). */
let globalHitAvg: CombatTextAvgState = { avg: 0, n: 0, atMs: 0 };
/** Per-target recent dig average — magnitude scale is relative to this. */
const hitAvgByEntity = new WeakMap<object, CombatTextAvgState>();

function pushEntityHitAvg(
  entity: object | null | undefined,
  amount: number,
  nowMs: number,
): CombatTextAvgState {
  if (!entity) {
    globalHitAvg = pushCombatTextAvg(globalHitAvg, amount, nowMs);
    return globalHitAvg;
  }
  const prev = hitAvgByEntity.get(entity) || { avg: 0, n: 0, atMs: 0 };
  const next = pushCombatTextAvg(prev, amount, nowMs);
  hitAvgByEntity.set(entity, next);
  return next;
}


function host(): CombatTextHost {
  return window as CombatTextHost;
}

export function isCombatTextEnabled(): boolean {
  return getSettings().combatTextEnabled !== false;
}

function combatTextPrefs(): CombatTextPrefs {
  return getSettings().combatText || COMBAT_TEXT_PREFS_CURRENT;
}

function mergeWindowMs(): number {
  const ms = combatTextPrefs().mergeWindowMs;
  return typeof ms === "number" && ms > 0 ? ms : FLOATER_MERGE_WINDOW_MS;
}

function entityKey(entity: EntityLike): string {
  if (entity.id != null && entity.id !== "") return String(entity.id);
  if (entity.name != null && entity.name !== "") return String(entity.name);
  return "";
}

function isOffTargetEntity(entity: EntityLike): boolean {
  const prefs = combatTextPrefs();
  if (!prefs.offTargetEnabled) return false;
  const focus = host().character?.target;
  if (focus == null || focus === "") return false;
  const key = entityKey(entity);
  if (!key) return false;
  return key !== String(focus);
}

function floaterChannel(
  colorName: string | undefined,
  kind?: string,
): "damage" | "heal" | "mp" {
  if (colorName === "mp") return "mp";
  if (
    colorName === "heal" ||
    colorName === "hp" ||
    colorName === "green" ||
    kind === "heal" ||
    kind === "lifesteal"
  ) {
    return "heal";
  }
  return "damage";
}

function shouldShowChannel(channel: "damage" | "heal" | "mp"): boolean {
  const p = combatTextPrefs();
  if (channel === "heal") return p.showHeal !== false;
  if (channel === "mp") return p.showMp !== false;
  return p.showDamage !== false;
}

function parseAmountFromMessage(message: string): number {
  const m = String(message).match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : 0;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object";
}

function nextFloaterId(): string {
  floaterSeq += 1;
  return "ecu-ft-" + floaterSeq;
}

function textQuality(): number {
  const q = host().text_quality;
  return typeof q === "number" && q > 0 ? q : 1;
}

function destroyFloater(text: FloaterText): void {
  const w = host();
  orphanFloaters.delete(text);
  const bg = text.__ecuCombat?.critBg?.text;
  if (bg) {
    try {
      bg.parent?.removeChild?.(bg);
      bg.destroy?.({ texture: true, baseTexture: true });
    } catch {
      /* ignore */
    }
  }
  try {
    // Already-detached floaters make stock remove_sprite spam "Sprite is orphan".
    if (!text.parent) {
      /* nothing to detach */
    } else if (typeof w.remove_sprite === "function") w.remove_sprite(text);
    else text.parent.removeChild?.(text);
  } catch {
    /* ignore */
  }
  try {
    text.destroy?.({ children: true, texture: true, baseTexture: true });
  } catch {
    /* ignore */
  }
}

function setScale(text: FloaterText, s: number): void {
  const scale = text.scale as
    | { x?: number; y?: number; set?: (x: number, y: number) => void }
    | undefined;
  if (!scale) return;
  if (typeof scale.set === "function") {
    scale.set(s, s);
    return;
  }
  scale.x = s;
  scale.y = s;
}

/** Newest (or freshly merged) floater draws above older ones. */
function bringToFront(text: FloaterText, boost = 0): void {
  floaterSeq += 1;
  text.zIndex = floaterSeq + boost;
  text.zOrder = -(floaterSeq + boost);
}

/** Blast headline stays above every per-mob number. */
const BLAST_Z_BOOST = 1e6;

const MERGE_GROW = 1.5;
const MERGE_GROW_MS = 160;
const MERGE_COUNT_MS = 220;

function easeOut(p: number): number {
  return 1 - (1 - p) ** 3;
}

/** Shown total right now (mid count-up or settled). */
function shownMergeTotal(meta: FloaterMeta, nowMs: number): number {
  const c = meta.count;
  if (!c) return meta.mergeAmount ?? 0;
  const p = Math.min(1, (nowMs - c.startMs) / MERGE_COUNT_MS);
  return c.from + (c.to - c.from) * easeOut(p);
}

/** Merge landed: grow once to x1.5 and count up to the new total. */
function startMergeTransition(
  meta: FloaterMeta,
  prevShown: number,
  last: number,
  nowMs: number,
): void {
  if (meta.mergedAt == null && meta.blastCount == null) meta.mergedAt = nowMs;
  meta.count = { from: prevShown, to: meta.mergeAmount ?? 0, last, startMs: nowMs };
}

function applyMergeCount(text: FloaterText, meta: FloaterMeta, nowMs: number): void {
  const c = meta.count;
  if (!c) return;
  const p = Math.min(1, (nowMs - c.startMs) / MERGE_COUNT_MS);
  const e = easeOut(p);
  const total = Math.round(c.from + (c.to - c.from) * e);
  const label =
    (meta.icon ?? "") +
    (meta.blastCount != null
      ? formatBlastFloater(total, meta.blastCount)
      : formatMergedFloater(total, Math.round(c.last * e) || Math.sign(c.last)));
  if (label !== text.text) refreshFloaterText(text, label);
  if (p >= 1) meta.count = undefined;
}

const MISS_POP_LIFE_MS = 800;

/** Damped sideways wobble over the first 300ms of a miss pop. */
function missShake(age: number): number {
  return age < 300 ? Math.sin(age / 22) * 3 * (1 - age / 300) : 0;
}

function applyMotion(text: FloaterText, nowMs: number): boolean {
  const meta = text.__ecuCombat;
  if (!meta) return false;
  const age = nowMs - meta.bornAt;
  if (age >= meta.lifeMs) {
    destroyFloater(text);
    return true;
  }
  if (age < 0) {
    // Blast ripple: waiting for its delayed birth.
    text.alpha = 0;
    return false;
  }
  const t = Math.min(1, Math.max(0, age / meta.lifeMs));
  if (meta.anchor && !meta.anchor.entity._destroyed) {
    const at = entityLocalToMap(meta.anchor.entity, meta.anchor.localY);
    meta.followX = at.x;
    meta.followY = at.y;
  }
  const path = floatFountainOffset(
    floatMotionProgress(t),
    meta.arcXDist,
    meta.arcShape,
  );
  // No pixel rounding: the map is scaled up, so whole-world-pixel steps stutter.
  text.x = meta.followX + meta.jitterX + path.x + (meta.shake ? missShake(age) : 0);
  text.y = meta.followY - path.rise;
  applyMergeCount(text, meta, nowMs);
  if (meta.sparkles) twinkleSparkles(meta.sparkles, age);
  const grow =
    meta.mergedAt != null
      ? 1 + (MERGE_GROW - 1) * easeOut(Math.min(1, (nowMs - meta.mergedAt) / MERGE_GROW_MS))
      : 1;
  const s =
    meta.baseScale *
    meta.qualityScale *
    grow *
    floatPopScale(age, meta.crit) *
    (meta.thrown ? floatExitScale(t) : 1);
  setScale(text, s);
  text.alpha = floatAlpha(t) * (meta.alphaMul ?? 1);
  if (meta.critBg) {
    const bg = meta.critBg.text;
    bg.x = text.x;
    // Centre the backdrop on the number's middle (number anchors at its bottom).
    bg.y = text.y - meta.critBg.lift * s;
    setScale(bg, s);
    bg.alpha = text.alpha * combatTextPrefs().critBackdropAlpha;
  }
  return false;
}

function ensureEntityTexts(entity: EntityLike): FloaterText[] {
  if (!entity.texts) entity.texts = [];
  return entity.texts;
}

function entityHeadLocalY(entity: EntityLike): number {
  const w = host();
  const h =
    typeof w.get_height === "function"
      ? w.get_height(entity)
      : ((entity.aheight || entity.height || 0) as number);
  // Spawn on the upper body (sprites anchor at the feet), not above the nameplate.
  return -h * 0.8;
}

function resolveColorName(args?: DTextArgs): string | undefined {
  if (!args || args.color == null) return undefined;
  const c = String(args.color);
  // Stock hit path uses `"red"`; treat as damage for scale/tint.
  if (c === "red") return "damage";
  if (c === "green") return "heal";
  // Stock passes its palette hex (e.g. pink `colors.heal`) — map back to the channel.
  const palette = host().colors;
  if (palette) {
    const lc = c.toLowerCase();
    for (const key of ["heal", "hp", "mp"]) {
      const v = palette[key];
      if (typeof v === "string" && v.toLowerCase() === lc) return key === "hp" ? "heal" : key;
    }
  }
  return c;
}

function sizeBoostFromArgs(args?: DTextArgs): number {
  if (args?.size === "huge") return 1.35;
  if (args?.size === "large") return 1.2;
  return 1;
}

type SpawnScaleOpts = {
  offTarget?: boolean;
  smallHit?: boolean;
  /** Recent dig average for this target (relative magnitude). */
  hitAvg?: number;
  /** Burned condition intensity — size burn ticks vs recent intensity. */
  burnIntensity?: number;
  burnIntensityAvg?: number;
  /** Source glyph prefixed to the number (potion / wand / bow). */
  icon?: string;
  /** Observed character's own damage / heal. */
  mine?: boolean;
};

type PendingBurnTick = {
  damage: number;
  intensity: number;
  atMs: number;
};

/** Stock paints burn ticks as `color: "red"` — match hit.source === "burn". */
const pendingBurnByTarget = new Map<string, PendingBurnTick>();
const PENDING_BURN_MS = 80;

function readBurnIntensity(entity: EntityLike | null | undefined): number {
  const n = entity?.s?.burned?.intensity;
  return typeof n === "number" && n > 0 ? n : 0;
}

function stashPendingBurnTick(data: HitLike): void {
  if (String(data.source ?? "") !== "burn") return;
  if (data.evade || data.miss || data.avoid) return;
  const targetId = data.id != null && data.id !== "" ? String(data.id) : "";
  if (!targetId) return;
  const damage = Math.round(Math.abs(Number(data.damage)));
  if (!(damage > 0)) return;
  const ent = findEntityById(targetId) as EntityLike | undefined;
  // Intensity only sizes the tick; a burn hit is burn even if `s.burned` is missing.
  const intensity = readBurnIntensity(ent);
  pendingBurnByTarget.set(targetId, {
    damage,
    intensity,
    atMs: performance.now(),
  });
}

type PendingHit = {
  hid: string;
  amount: number;
  heal: boolean;
  atMs: number;
  blast?: BlastGroup;
};

/** One attacker's AoE damage across many targets in a short burst (cleave / aoe flag). */
type BlastGroup = {
  hid: string;
  targets: Map<string, number>;
  total: number;
  firstMs: number;
  lastMs: number;
  text?: FloaterText;
  /** Explosion / blast splash: one shared crit roll, so a crit restyles the total. */
  splash?: boolean;
  /** Skill glyph in front of the total (cleave axe, shadowstrike dagger, splash boom). */
  icon?: string;
};
const blastByAttacker = new Map<string, BlastGroup>();
const BLAST_GAP_MS = 150;
const BLAST_MAX_MS = 400;
const BLAST_HEADLINE_SCALE = 2.3;
/** Observed character's own numbers read a notch bigger. */
const MINE_SCALE = 1.15;
const REGULAR_SIZE_BOOST = 1.15;
const CRIT_SIZE_TRIM = 0.88;
/** Heals sat a size under hits; lift them clear of the damage spray. */
const HEAL_SIZE_BOOST = 1.3;
/** Above per-hit digs; below blast pack headline (`BLAST_Z_BOOST`). */
const HEAL_Z_BOOST = 5e5;
/** Pink (AL's own heal colour) fading into green, top to bottom. */
const HEAL_GRADIENT = ["#ff9ad5", "#4dff88"];

/** Pack blast worth a headline — only in compact mode; explicit keeps per-mob numbers. */
function packBlast(g: BlastGroup | undefined): BlastGroup | undefined {
  const prefs = combatTextPrefs();
  if (!g || g.targets.size < prefs.packMinTargets) return undefined;
  return prefs.blastMode === "explicit" ? undefined : g;
}

function joinBlast(
  key: string,
  targetId: string,
  amount: number,
  now: number,
  splash: boolean,
  source: string,
): BlastGroup {
  let g = blastByAttacker.get(key);
  if (!g || now - g.lastMs > BLAST_GAP_MS || now - g.firstMs > BLAST_MAX_MS) {
    // Key is "hid" or "hid:pid"; character names never contain ":".
    g = { hid: key.split(":")[0]!, targets: new Map(), total: 0, firstMs: now, lastMs: now };
    blastByAttacker.set(key, g);
  }
  g.targets.set(targetId, (g.targets.get(targetId) || 0) + amount);
  g.total += amount;
  g.lastMs = now;
  if (splash) g.splash = true;
  if (!g.icon || splash) g.icon = packIcon(source, splash);
  return g;
}

function packIcon(source: string, splash: boolean): string | undefined {
  if (splash) return "\u{1F4A5}";
  if (source === "cleave") return "\u{1FA93}";
  if (source === "shadowstrike") return "\u{1F5E1}️";
  return undefined;
}
type HitSourceLike = EntityLike & {
  ctype?: string;
};
type HitMatch = { found: boolean; source?: HitSourceLike; blast?: BlastGroup };

/** Socket `hit` source per target, consumed by the matching stock `d_text`. */
const pendingHitsByTarget = new Map<string, PendingHit[]>();
const PENDING_HIT_MS = 250;

function stashPendingHit(data: HitLike): void {
  if (String(data.source ?? "") === "burn") return;
  if (data.evade || data.miss || data.avoid) return;
  const targetId = data.id != null && data.id !== "" ? String(data.id) : "";
  const hid = data.hid != null && data.hid !== "" ? String(data.hid) : "";
  const heal = data.heal != null;
  const amount = Math.round(Math.abs(Number(heal ? data.heal : data.damage)));
  if (!targetId || !hid || !(amount > 0)) return;
  const prefs = combatTextPrefs();
  const packKey = aoePackKey(data, { cleave: prefs.packCleave, splash: prefs.packSplash });
  const now = performance.now();
  const queue = (pendingHitsByTarget.get(targetId) || []).filter(
    (p) => now - p.atMs <= PENDING_HIT_MS,
  );
  queue.push({
    hid,
    amount,
    heal,
    atMs: now,
    // Per attack (pid): cleave, or one arrow's explosion — never a whole 3shot volley.
    blast: !heal && packKey ? joinBlast(packKey, targetId, amount, now, !!data.splash, String(data.source ?? "")) : undefined,
  });
  pendingHitsByTarget.set(targetId, queue);
}

/** Drop stashes no d_text claimed (dead mob, paused, offscreen) — mob ids are unique, so they'd pile up forever. */
function pruneStaleHitState(now: number): void {
  pendingHitsByTarget.forEach((q, k) => {
    if (!q.some((p) => now - p.atMs <= PENDING_HIT_MS)) pendingHitsByTarget.delete(k);
  });
  pendingBurnByTarget.forEach((p, k) => {
    if (now - p.atMs > PENDING_BURN_MS) pendingBurnByTarget.delete(k);
  });
  // joinBlast starts a fresh group after the gap anyway; pending hits keep their own ref.
  blastByAttacker.forEach((g, k) => {
    if (now - g.lastMs > BLAST_GAP_MS) blastByAttacker.delete(k);
  });
}

/** Pop the socket hit that produced this floater (matched by amount). */
function takePendingHit(
  entity: EntityLike | null,
  amount: number,
  heal: boolean,
  nowMs: number,
): HitMatch {
  const amt = Math.round(Math.abs(amount));
  const key = entity ? entityKey(entity) : "";
  // Map-space floaters have no target: search every target's queue by amount.
  const keys = key ? [key] : Array.from(pendingHitsByTarget.keys());
  for (const k of keys) {
    const queue = pendingHitsByTarget.get(k);
    if (!queue) continue;
    const i = queue.findIndex(
      (p) => p.heal === heal && p.amount === amt && nowMs - p.atMs <= PENDING_HIT_MS,
    );
    if (i < 0) continue;
    const hit = queue[i]!;
    queue.splice(i, 1);
    if (!queue.length) pendingHitsByTarget.delete(k);
    return {
      found: true,
      source: findEntityById(hit.hid) as HitSourceLike | undefined,
      blast: hit.blast,
    };
  }
  return { found: false };
}

/** Class tint for player damage, source icon for heals / pots. */
function resolveHitSource(
  entity: EntityLike | null,
  msg: string,
  colorName: string | undefined,
  args: DTextArgs | undefined,
  nowMs: number,
): {
  colorName: string | undefined;
  args: DTextArgs | undefined;
  icon?: string;
  blast?: BlastGroup;
  /** Priest / ranger heal — gets sparkles. */
  glitter?: boolean;
  /** Observed character dealt / cast it. */
  mine?: boolean;
} {
  const amt = parseAmountFromMessage(msg);
  if (!(amt > 0)) return { colorName, args };
  if (colorName === "damage") {
    const hit = takePendingHit(entity, amt, false, nowMs);
    const tint = classDamageColor(hit.source);
    // Player blasts only; mob AoE on the party keeps plain numbers.
    // Keep pack even when class tint is unknown (ctype missing) so compact AoE still works.
    const blast =
      hit.source?.type === "character" ? packBlast(hit.blast) : undefined;
    if (!tint) return { colorName, args, blast, mine: isMe(hit.source) };
    return { colorName: tint, args: { ...args, color: tint }, blast, mine: isMe(hit.source) };
  }
  // Stock heals may be drawn unsigned ("120"), so only rule out explicit minus.
  if (floaterChannel(colorName, args?.kind) !== "damage" && !msg.trim().startsWith("-")) {
    const hit = takePendingHit(entity, amt, true, nowMs);
    return { colorName, args, icon: healIcon(hit, args), glitter: hit.found, mine: isMe(hit.source) };
  }
  return { colorName, args };
}

function isMe(src: HitSourceLike | undefined): boolean {
  const me = host().character?.id;
  return !!src && me != null && String(src.id) === String(me);
}

/** Class damage hex when a player landed this hit; mob / unknown -> undefined. */
function classDamageColor(src: HitSourceLike | undefined): string | undefined {
  if (!src || src.type !== "character" || !combatTextPrefs().classColors) return undefined;
  const ctype = String(src.ctype || "").toLowerCase();
  return isPlayerClass(ctype) ? resolveClassColor(ctype) : undefined;
}

/**
 * Heal floater icon: bow for ranger (cupid) heals, syringe otherwise (priest);
 * potion for unmatched stock hp/mp heals (shortcut: regen_hp/regen_mp also land here).
 */
function healIcon(hit: HitMatch, args: DTextArgs | undefined): string | undefined {
  if (!combatTextPrefs().healIcons) return undefined;
  if (args?.kind === "lifesteal") return "\u{1F9DB}";
  if (hit.found) {
    return String(hit.source?.ctype || "").toLowerCase() === "ranger" ? "\u{1F3F9}" : "\u{1F489}";
  }
  // Healer cast without a matched socket hit still gets the syringe.
  if (args?.kind === "heal" || args?.kind === "hp") return "\u{1F489}";
  // Stock pots omit kind; other synthetic crumbs (mp shield, …) stay icon-free.
  return args?.kind ? undefined : "\u{1F9EA}";
}

function takePendingBurnTick(
  entity: EntityLike,
  damage: number,
  nowMs: number,
): PendingBurnTick | null {
  const key = entityKey(entity);
  if (!key) return null;
  const pending = pendingBurnByTarget.get(key);
  if (!pending) return null;
  pendingBurnByTarget.delete(key);
  if (nowMs - pending.atMs > PENDING_BURN_MS) return null;
  if (Math.abs(pending.damage - Math.round(Math.abs(damage))) > 0) return null;
  return pending;
}

function computeBaseScale(
  message: string,
  colorName: string | undefined,
  args?: DTextArgs,
  opts?: SpawnScaleOpts,
): number {
  const prefs = combatTextPrefs();
  const critish = isCritish(colorName, args, message);
  // Prefer prefs.critsScale when embiggenCrits; else drop explicit crit embiggen.
  let scaleArgs = args;
  if (critish && prefs.embiggenCrits === false && args?.scale != null) {
    scaleArgs = { ...args, scale: undefined };
  } else if (
    critish &&
    prefs.embiggenCrits &&
    (args?.scale == null || args.scale === 1.65)
  ) {
    scaleArgs = { ...args, scale: prefs.critsScale };
  }
  const lane = motionLaneFor(colorName, args, message);
  const status =
    lane === "vertical" ||
    isEmphaticCombatLabel(message) ||
    isStatusCombatColor(colorName);
  const burnIntensity =
    typeof opts?.burnIntensity === "number" && opts.burnIntensity > 0
      ? opts.burnIntensity
      : 0;
  const importance = resolveFloatScale({
    scale: scaleArgs?.scale,
    kind:
      scaleArgs?.kind ||
      (burnIntensity
        ? "burn"
        : status
          ? "status"
          : colorName === "crit"
            ? "crit"
            : undefined),
    color: burnIntensity ? "burn" : colorName,
    text: message,
    status: status && !burnIntensity && colorName !== "burn",
    avg: burnIntensity
      ? opts?.burnIntensityAvg
      : opts?.hitAvg,
    magnitudeAmount: burnIntensity || undefined,
  });
  // Explicit scale (Prism crit / NameplateSCT critsScale) already carries size —
  // don't also multiply stock `size: "huge"`.
  let scale =
    typeof scaleArgs?.scale === "number" && scaleArgs.scale > 0
      ? importance
      : importance * sizeBoostFromArgs(scaleArgs);
  // NameplateSCT formatting.size relative to pre-knob ECU size (14).
  scale *= prefs.baseSize / COMBAT_TEXT_BASE_SIZE_REF;
  if (opts?.offTarget) scale *= prefs.offTargetSize;
  if (opts?.smallHit) scale *= prefs.smallHitsScale;
  // Plain hits read a notch bigger; crits trimmed so the gap stays but doesn't shout.
  if (critish) scale *= CRIT_SIZE_TRIM;
  else if (lane === "fountain" || lane === "diagonal") scale *= REGULAR_SIZE_BOOST;
  if (colorName === "heal") scale *= HEAL_SIZE_BOOST;
  if (opts?.mine) scale *= MINE_SCALE;
  return scale;
}

function isCritish(
  colorName: string | undefined,
  args?: DTextArgs,
  message?: string,
): boolean {
  if (args?.kind === "crit" || colorName === "crit") return true;
  if (message && / \d+(\.\d+)?X$/i.test(message)) return true;
  return false;
}

type ArcCrowd = {
  /** Nearby mobs + live crumbs — widens arc distance. */
  crowd: number;
  /** Local Y band so packed targets don't share one SCT column. */
  packY: number;
};

/**
 * Pack pressure + vertical slot from world-Y order among neighbours.
 * Same-tile kobolds still get distinct rows via stable id order.
 */
function measureArcCrowd(entity: EntityLike): ArcCrowd {
  const bag = host().entities as
    | Record<string, EntityLike>
    | EntityLike[]
    | undefined;
  if (!bag) return { crowd: 0, packY: 0 };

  const all: EntityLike[] = Array.isArray(bag) ? bag : Object.values(bag);
  const origin = entityWorldXY(entity);
  const r2 = FLOAT_ARC_CROWD_RADIUS * FLOAT_ARC_CROWD_RADIUS;
  const pack: { ent: EntityLike; y: number; id: string }[] = [
    {
      ent: entity,
      y: origin.y,
      id: entity.id != null ? String(entity.id) : "",
    },
  ];
  for (let i = 0; i < all.length; i++) {
    const other = all[i];
    if (!other || other === entity || other._destroyed) continue;
    if (typeof other.addChild !== "function") continue;
    const p = entityWorldXY(other);
    const dx = p.x - origin.x;
    const dy = p.y - origin.y;
    if (dx * dx + dy * dy > r2) continue;
    pack.push({
      ent: other,
      y: p.y,
      id: other.id != null ? String(other.id) : "",
    });
  }

  pack.sort((a, b) => {
    if (a.y !== b.y) return a.y - b.y;
    if (a.id < b.id) return -1;
    if (a.id > b.id) return 1;
    return 0;
  });
  let index = 0;
  for (let i = 0; i < pack.length; i++) {
    if (pack[i]!.ent === entity) {
      index = i;
      break;
    }
  }
  // Width follows other targets only — solo / one neighbour keeps a short arc.
  return {
    crowd: Math.max(0, pack.length - 1),
    packY: floatPackYOffset(index, pack.length),
  };
}

function motionLaneFor(
  colorName?: string,
  args?: DTextArgs,
  message?: string,
) {
  const lane = resolveFloaterMotionLane({
    color: colorName,
    kind: args?.kind,
    text: message,
  });
  return lane === "diagonal" && combatTextPrefs().blastMotion === "arc" ? "fountain" : lane;
}

function makeArcXDist(
  crowd = 0,
  colorName?: string,
  args?: DTextArgs,
  message?: string,
): number {
  return nextFloatArcXDist({
    crowd,
    lane: motionLaneFor(colorName, args, message),
  });
}

function makeArcShape(
  colorName?: string,
  args?: DTextArgs,
  message?: string,
): FloatArcShape {
  return nextFloatArcShape({
    lane: motionLaneFor(colorName, args, message),
  });
}

function headLocalY(
  entity: EntityLike,
  colorName: string | undefined,
  args?: DTextArgs,
  message?: string,
): number {
  let y = entityHeadLocalY(entity);
  if (
    isEmphaticCombatLabel(message) ||
    isStatusCombatColor(colorName) ||
    colorName === "crit"
  ) {
    y -= 6;
  }
  if (typeof args?.y === "number") y -= args.y;
  // args.offset is stock's per-hit stacking (`-offsets*25-10` for hit_text / kill_text / crit);
  // our lanes do their own motion, so honouring it pushed each label one slot higher.
  return y;
}

function refreshFloaterText(text: FloaterText, next: string): void {
  text.text = next;
  if (typeof text.updateText === "function") {
    try {
      text.updateText();
    } catch {
      /* ignore */
    }
  }
}

function createFloaterText(
  message: string,
  colorName: string | undefined,
  args: DTextArgs | undefined,
  opts?: SpawnScaleOpts & {
    mergeAmount?: number;
    crowd?: number;
    /** Crit chrome without the crit fan motion (blast totals). */
    critStyle?: boolean;
  },
): FloaterText | null {
  const w = host();
  const Text = w.PIXI && w.PIXI.Text;
  if (typeof Text !== "function") return null;

  const prefs = combatTextPrefs();
  const msg = String(message ?? "");
  const tint = floatTextTint(colorName);
  const q = textQuality();
  const fontSize = prefs.baseSize * q;
  const lane = motionLaneFor(colorName, args, msg);
  const crit = lane === "critFan";
  const thrown = crit || lane === "fountain" || lane === "diagonal";
  const style = combatTextStylePatch(tint, fontSize, crit || !!opts?.critStyle);
  if (colorName === "heal") {
    style.fill = HEAL_GRADIENT;
    style.fillGradientStops = [0.2, 0.85];
  }
  if (opts?.mine) {
    // Own numbers: bright rim + soft glow in the number's colour.
    style.stroke = "#ffffff";
    style.strokeThickness = crit ? 5 : 4;
    style.dropShadowColor = style.fill instanceof Array ? style.fill[1]! : style.fill;
    style.dropShadowBlur = 6;
    style.dropShadowDistance = 0;
    style.dropShadowAlpha = 1;
  }
  const text = new Text((opts?.icon ?? "") + msg, style) as FloaterText;
  text.type = "text";
  bringToFront(
    text,
    floaterChannel(colorName, args?.kind) === "heal" ? HEAL_Z_BOOST : 0,
  );
  text.roundPixels = false;
  text.anchor?.set?.(0.5, 1);
  if (w.use_layers && w.text_layer) {
    text.parentGroup = text.displayGroup = w.text_layer;
  } else if (w.text_layer) {
    text.displayGroup = w.text_layer;
  }

  let alphaMul = prefs.alpha;
  if (opts?.offTarget) alphaMul *= prefs.offTargetAlpha;
  alphaMul = Math.max(0.05, Math.min(1, alphaMul));

  const id = nextFloaterId();
  const baseScale = computeBaseScale(msg, colorName, args, opts);
  // MISS / EVADE / AVOID: stay on the target and shake — no trip up the status column.
  const missPop = isMissCombatLabel(msg);
  const mergeAmount = opts?.mergeAmount;
  const parsed =
    typeof mergeAmount === "number" ? null : parseMergeableFloater(msg);
  text.__ecuCombat = {
    id,
    bornAt: performance.now(),
    lifeMs: missPop
      ? MISS_POP_LIFE_MS
      : lane === "vertical"
        ? FLOAT_STATUS_LIFE_MS
        : FLOAT_TEXT_LIFE_MS,
    followX: 0,
    followY: 0,
    // Status / foot labels stay in a straight column on the target.
    jitterX: thrown ? floatJitterX(id) : 0,
    arcXDist: missPop ? 0 : makeArcXDist(opts?.crowd ?? 0, colorName, args, msg),
    arcShape: missPop
      ? { arcTop: 6, arcBottom: 0, diagonal: true }
      : makeArcShape(colorName, args, msg),
    shake: missPop,
    baseScale,
    qualityScale: q > 1 ? 1 / q : 1,
    color: colorName,
    alphaMul,
    crit,
    thrown,
    icon: opts?.icon,
    mine: opts?.mine,
    ...(typeof mergeAmount === "number"
      ? { mergeAmount }
      : parsed
        ? { mergeAmount: parsed.amount }
        : {}),
  };
  text.alpha = alphaMul;
  // Keep stock fade fields inert if something else inspects them.
  text.last_fade = new Date();
  text.anim_time = 1000;
  text.disp_m = 0;
  if (typeof text.updateText === "function") {
    try {
      text.updateText();
    } catch {
      /* ignore */
    }
  }
  return text;
}

function entityWorldXY(entity: EntityLike): { x: number; y: number } {
  const w = host();
  const x =
    typeof w.get_x === "function"
      ? w.get_x(entity)
      : typeof entity.real_x === "number"
        ? entity.real_x
        : typeof entity.x === "number"
          ? entity.x
          : 0;
  const y =
    typeof w.get_y === "function"
      ? w.get_y(entity)
      : typeof entity.real_y === "number"
        ? entity.real_y
        : typeof entity.y === "number"
          ? entity.y
          : 0;
  return { x, y };
}

function listNearbyEntities(entity: EntityLike): EntityLike[] {
  const bag = host().entities as
    | Record<string, EntityLike>
    | EntityLike[]
    | undefined;
  if (!bag) return [];
  const all: EntityLike[] = Array.isArray(bag) ? bag : Object.values(bag);
  const origin = entityWorldXY(entity);
  const r2 = COMBAT_TEXT_CLUMP_MERGE_RADIUS * COMBAT_TEXT_CLUMP_MERGE_RADIUS;
  const out: EntityLike[] = [];
  for (let i = 0; i < all.length; i++) {
    const other = all[i];
    if (!other || other === entity || other._destroyed) continue;
    if (typeof other.addChild !== "function") continue;
    const p = entityWorldXY(other);
    const dx = p.x - origin.x;
    const dy = p.y - origin.y;
    if (dx * dx + dy * dy <= r2) out.push(other);
  }
  return out;
}

/**
 * Prism rapid-hit merge: same color within merge window → `-total (+last)`.
 * Same entity first; then other entities inside clump radius (stacked packs).
 */
function tryMergeIntoExisting(
  list: FloaterText[],
  message: string,
  colorName: string | undefined,
  args: DTextArgs | undefined,
  nowMs: number,
  hitAvg = 0,
  icon?: string,
  mine?: boolean,
): boolean {
  const parsed = parseMergeableFloater(message);
  if (!parsed) return false;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const live = list[i];
    const meta = live?.__ecuCombat;
    if (!live || !meta) continue;
    if (!sameFloaterMergeLane(meta.color, colorName)) continue;
    if (meta.icon !== icon) continue;
    if (!!meta.mine !== !!mine) continue;
    if (meta.critBg) continue;
    if (typeof meta.mergeAmount !== "number") continue;
    const age = nowMs - meta.bornAt;
    if (age < 0 || age > mergeWindowMs()) continue;

    const prevShown = shownMergeTotal(meta, nowMs);
    meta.mergeAmount += parsed.amount;
    // Keep fountain progress — resetting bornAt snapped crumbs back to spawn.
    meta.bornAt = bumpFloaterBornAtOnMerge(
      meta.bornAt,
      nowMs,
      meta.lifeMs,
    );
    bringToFront(
      live,
      floaterChannel(colorName, args?.kind) === "heal" ? HEAL_Z_BOOST : 0,
    );
    startMergeTransition(meta, prevShown, parsed.amount, nowMs);
    live.alpha = meta.alphaMul ?? 1;
    return true;
  }
  return false;
}

/**
 * Same-entity merge always; neighbour clump merge when prefs.clumpMerge.
 */
function tryMergeClump(
  entity: EntityLike,
  message: string,
  colorName: string | undefined,
  args: DTextArgs | undefined,
  nowMs: number,
  hitAvg = 0,
  icon?: string,
  mine?: boolean,
): boolean {
  if (
    tryMergeIntoExisting(
      ensureEntityTexts(entity),
      message,
      colorName,
      args,
      nowMs,
      hitAvg,
      icon,
      mine,
    )
  ) {
    return true;
  }
  if (!combatTextPrefs().clumpMerge) return false;
  const nearby = listNearbyEntities(entity);
  for (let i = 0; i < nearby.length; i++) {
    const other = nearby[i]!;
    if (
      tryMergeIntoExisting(
        ensureEntityTexts(other),
        message,
        colorName,
        args,
        nowMs,
        hitAvg,
        icon,
        mine,
      )
    ) {
      return true;
    }
  }
  return false;
}

function clearPendingCrit(entity: object): void {
  const pending = pendingCritByEntity.get(entity);
  if (!pending) return;
  pendingCritByEntity.delete(entity);
}

function stashPendingCrit(
  entity: EntityLike,
  label: string,
  args?: DTextArgs,
): void {
  clearPendingCrit(entity);
  pendingCritFlushSeq += 1;
  const flushId = pendingCritFlushSeq;
  const atMs = performance.now();
  pendingCritByEntity.set(entity, { label, atMs, args, flushId });
  window.setTimeout(() => {
    const pending = pendingCritByEntity.get(entity);
    if (!pending || pending.flushId !== flushId) return;
    pendingCritByEntity.delete(entity);
    // Unpaired multiplier (no damage crumb) — still show it.
    spawnOnEntityFresh(pending.label, entity, {
      ...pending.args,
      color: "crit",
      scale: pending.args?.scale ?? 1.65,
      size: pending.args?.size ?? "huge",
    });
  }, CRIT_PAIR_WINDOW_MS);
}

function spawnOnEntityFresh(
  message: string,
  entity: EntityLike,
  args?: DTextArgs,
  opts?: SpawnScaleOpts,
): FloaterText | null {
  const w = host();
  const burn =
    typeof opts?.burnIntensity === "number" && opts.burnIntensity > 0;
  const colorName = burn ? "burn" : resolveColorName(args);
  const list = ensureEntityTexts(entity);
  const crowd = measureArcCrowd(entity);
  const text = createFloaterText(message, colorName, args, {
    ...opts,
    crowd: crowd.crowd,
  });
  if (!text || !text.__ecuCombat) return null;

  const meta = text.__ecuCombat;
  // Pack Y: world-Y order among neighbours so stacked mobs don't share a column.
  const localY = headLocalY(entity, colorName, args, message) + crowd.packY;
  const at = entityLocalToMap(entity, localY);
  meta.followX = at.x;
  meta.followY = at.y;
  meta.pinned = true;
  // Status text follows its entity's head; numbers stay where the target was.
  if (motionLaneFor(colorName, args, message) === "vertical") meta.anchor = { entity, localY };
  addOrphanFloater(text, w.map);
  // Listed on the entity either way so same-target merges can find it.
  list.splice(0, 0, text);

  if (args?.s && typeof w.sfx === "function") {
    w.sfx(args.s, text.x, text.y);
  }
  return text;
}

/** Entity-local point (x 0, `localY`) in map coordinates. */
function entityLocalToMap(entity: EntityLike, localY: number): { x: number; y: number } {
  const map = host().map as
    | { toLocal?: (p: { x: number; y: number }, from?: unknown) => { x: number; y: number } }
    | undefined;
  if (map && typeof map.toLocal === "function") {
    try {
      const p = map.toLocal({ x: 0, y: localY }, entity);
      if (Number.isFinite(p.x) && Number.isFinite(p.y)) return { x: p.x, y: p.y };
    } catch {
      /* fall through */
    }
  }
  const o = entityWorldXY(entity);
  return { x: o.x, y: o.y + localY };
}

/** Watermark behind the dig — high alpha made `2X` read as a second floater. */
const CRIT_BG_SIZE = 1.7;

/** Crit multiplier (`2X`) as a big faint backdrop behind its number. */
function attachCritLabel(number: FloaterText, label: string): void {
  if (!(combatTextPrefs().critBackdropAlpha > 0)) return;
  const meta = number.__ecuCombat;
  const parent = number.parent as
    | {
        addChildAt?: (c: FloaterText, i: number) => void;
        getChildIndex?: (c: FloaterText) => number;
        addChild?: (c: FloaterText) => void;
      }
    | null
    | undefined;
  const Text = host().PIXI?.Text;
  if (!meta || !parent || typeof Text !== "function") return;
  const q = textQuality();
  // Plain style — crit stroke/gradient on the watermark made it shout as a second dig.
  const bg = new Text(
    label,
    combatTextStylePatch(
      floatTextTint(meta.color),
      combatTextPrefs().baseSize * q * CRIT_BG_SIZE,
      false,
    ),
  ) as FloaterText;
  bg.roundPixels = false;
  bg.anchor?.set?.(0.5, 0.5);
  bg.parentGroup = number.parentGroup;
  bg.displayGroup = number.displayGroup;
  // Just behind its number in both PIXI sort conventions.
  bg.zIndex = (number.zIndex ?? 0) - 0.5;
  bg.zOrder = (number.zOrder ?? 0) + 0.5;
  bg.alpha = 0;
  const idx = parent.getChildIndex?.(number);
  if (typeof idx === "number" && idx >= 0 && parent.addChildAt) parent.addChildAt(bg, idx);
  else parent.addChild?.(bg);
  const h = number.getLocalBounds?.().height ?? combatTextPrefs().baseSize * q;
  meta.critBg = { text: bg, lift: h / 2 };
}

function isBurnProcLabel(msg: string): boolean {
  // Any wording ("BURN", "Burned!", "BURNING") — but never a numeric tick.
  return /burn/i.test(msg) && !/\d/.test(msg);
}

/**
 * Brief grace after `s.burned` drops so a one-frame flicker doesn't pop the finale.
 * Foot label stays put during the grace; then finale flies and the foot clears —
 * no twin totals lingering under the feet.
 */
const FOOT_BURN_END_GRACE_MS = 250;
/** One flicker left of the total — more than that reads as noise under the feet. */
const FOOT_FLAMES = 1;

type FootBurn = {
  text: FloaterText;
  /** `tick / intensity` under the total. */
  detail: FloaterText;
  flames: FloaterText[];
  total: number;
  bornAt: number;
  endedAt?: number;
};
const footBurns = new Map<EntityLike, FootBurn>();
let footBurnRaf = 0;

function removeFootBurn(entity: EntityLike, fb: FootBurn): void {
  footBurns.delete(entity);
  try {
    fb.text.parent?.removeChild?.(fb.text);
    fb.text.destroy?.({ children: true, texture: true, baseTexture: true });
  } catch {
    /* ignore */
  }
}

/** Burn just ran out: pop the whole burn's damage over the head. */
function showBurnFinale(entity: EntityLike, total: number): void {
  if (!(total > 0) || !shouldShowChannel("damage")) return;
  spawnOnEntityFresh(
    "-" + Math.round(total).toLocaleString("en-US"),
    entity,
    { color: "burn", kind: "burn", scale: 2 },
    { icon: "\u{1F525} " },
  );
}

/** Flames flicker on staggered beats, tucked left of the total. */
function animateFootBurn(fb: FootBurn, now: number): void {
  const age = now - fb.bornAt;
  // Texture width = the number's own glyphs; local bounds would include the flames.
  const tex = (fb.text as { texture?: { width?: number } }).texture;
  const half = (tex?.width ?? 40) / 2;
  const q = textQuality();
  for (let i = 0; i < fb.flames.length; i++) {
    const f = fb.flames[i];
    const beat = Math.sin(age / 140 + i * 2.1);
    f.x = -half - q - i * 5 * q;
    f.y = 2 - 2 * Math.max(0, beat);
    f.alpha = 0.55 + 0.45 * Math.max(0, beat);
    setScale(f, 0.85 + 0.25 * Math.max(0, beat));
  }
}

function tickFootBurns(): void {
  footBurnRaf = 0;
  const now = performance.now();
  for (const [entity, fb] of [...footBurns]) {
    if (entity._destroyed) {
      // Burned to death: the burn never "ends", so show its total where the mob fell.
      if (fb.endedAt == null && fb.total > 0 && shouldShowChannel("damage")) {
        const p = entityWorldXY(entity);
        const h = typeof entity.aheight === "number" ? entity.aheight : 24;
        spawnOnMap("\u{1F525} -" + Math.round(fb.total).toLocaleString("en-US"), p.x, p.y - h, {
          color: "burn",
          kind: "burn",
          scale: 2,
        });
      }
      removeFootBurn(entity, fb);
      continue;
    }
    animateFootBurn(fb, now);
    if (entity.s?.burned) {
      fb.endedAt = undefined;
      fb.text.alpha = 1;
      continue;
    }
    if (fb.endedAt == null) fb.endedAt = now;
    if (now - fb.endedAt < FOOT_BURN_END_GRACE_MS) continue;
    showBurnFinale(entity, fb.total);
    removeFootBurn(entity, fb);
  }
  if (footBurns.size) footBurnRaf = window.requestAnimationFrame(tickFootBurns);
}

/**
 * Burn label pinned under the feet until the burn ends: running total with
 * `tick / intensity` under it. When the burn drops, the total pops overhead.
 */
function addFootBurn(entity: EntityLike, damage: number, intensity: number): void {
  let fb = footBurns.get(entity);
  // A fresh burn after the last one ended starts a new total.
  if (fb && fb.endedAt != null) {
    removeFootBurn(entity, fb);
    fb = undefined;
  }
  const detail = formatBurnFloater(damage, intensity);
  const fmt = (v: number) => Math.round(Math.abs(v)).toLocaleString("en-US");
  if (fb) {
    fb.total += Math.abs(damage);
    refreshFloaterText(fb.text, fmt(fb.total));
    refreshFloaterText(fb.detail, detail);
    return;
  }
  const w = host();
  const Text = w.PIXI?.Text;
  if (typeof Text !== "function" || typeof entity.addChild !== "function") return;
  const q = textQuality();
  const size = combatTextPrefs().baseSize * q;
  const tint = floatTextTint("burn");
  const total = Math.abs(damage);
  const text = new Text(fmt(total), combatTextStylePatch(tint, size)) as FloaterText;
  text.roundPixels = false;
  text.anchor?.set?.(0.5, 0);
  if (w.use_layers && w.text_layer) text.parentGroup = text.displayGroup = w.text_layer;
  else if (w.text_layer) text.displayGroup = w.text_layer;
  // Entity sprites anchor at the feet (local y 0).
  text.x = 0;
  text.y = 4;
  setScale(text, q > 1 ? 1 / q : 1);

  const sub = new Text(detail, combatTextStylePatch(tint, size * 0.62)) as FloaterText;
  sub.roundPixels = false;
  sub.anchor?.set?.(0.5, 0);
  sub.y = (text.getLocalBounds?.().height ?? size) - 2 * q;
  text.addChild?.(sub);

  const flames: FloaterText[] = [];
  for (let i = 0; i < FOOT_FLAMES; i++) {
    const f = new Text("\u{1F525}", combatTextStylePatch(tint, size * 0.8)) as FloaterText;
    f.roundPixels = false;
    f.anchor?.set?.(1, 0);
    text.addChild?.(f);
    flames.push(f);
  }

  entity.addChild(text);
  const created: FootBurn = { text, detail: sub, flames, total, bornAt: performance.now() };
  footBurns.set(entity, created);
  animateFootBurn(created, created.bornAt);
  if (!footBurnRaf) footBurnRaf = window.requestAnimationFrame(tickFootBurns);
}

/** Emoji per debuff; anything else that G flags as a debuff gets the generic marker. */
const EFFECT_EMOJI: Record<string, string> = {
  stunned: "\u{1F4AB}",
  frozen: "\u2744\uFE0F",
  deepfreezed: "\u{1F9CA}",
  poisoned: "\u2620\uFE0F",
  cursed: "\u{1F441}\uFE0F",
  sleeping: "\u{1F4A4}",
  marked: "\u{1F3AF}",
  fingered: "\u{1F449}",
  tangled: "\u{1F578}\uFE0F",
  shocked: "\u26A1",
  sick: "\u{1F922}",
  weakness: "\u{1F940}",
};
const EFFECT_FALLBACK = "\u{1F53B}";
/** Stop watching an entity this long after its last floater once it has no debuffs. */
const EFFECT_IDLE_MS = 5000;

type EffectRow = { text?: FloaterText; shown: string; known: Set<string>; lastHitMs: number };
const effectRows = new Map<EntityLike, EffectRow>();
let effectRaf = 0;

/** Active debuff keys on the entity (burn has its own foot label). */
function activeDebuffs(entity: EntityLike): string[] {
  const s = (entity.s || {}) as Record<string, unknown>;
  return Object.keys(s).filter((k) => k !== "burned" && s[k] && isConditionDebuff(k));
}

function watchEffects(entity: EntityLike): void {
  if (!combatTextPrefs().effectIcons) return;
  const row = effectRows.get(entity);
  if (row) row.lastHitMs = performance.now();
  else effectRows.set(entity, { shown: "", known: new Set(), lastHitMs: performance.now() });
  if (!effectRaf) effectRaf = window.requestAnimationFrame(tickEffects);
}

function dropEffectRow(entity: EntityLike, row: EffectRow): void {
  if (row.text) {
    row.text.parent?.removeChild?.(row.text);
    row.text.destroy?.();
  }
  effectRows.delete(entity);
}

function tickEffects(): void {
  effectRaf = 0;
  const now = performance.now();
  const on = combatTextPrefs().effectIcons;
  for (const [entity, row] of [...effectRows]) {
    const keys = on && !entity._destroyed ? activeDebuffs(entity) : [];
    if (!keys.length && (!on || entity._destroyed || now - row.lastHitMs > EFFECT_IDLE_MS)) {
      dropEffectRow(entity, row);
      continue;
    }
    for (const k of keys) {
      if (row.known.has(k)) continue;
      // New debuff: say it once over the head, then it lives as an icon under the feet.
      spawnOnEntityFresh(
        (EFFECT_EMOJI[k] ?? EFFECT_FALLBACK) + " " + conditionDisplayName(k).toUpperCase(),
        entity,
        { color: "stun" },
      );
    }
    row.known = new Set(keys);
    const label = keys.map((k) => EFFECT_EMOJI[k] ?? EFFECT_FALLBACK).join("");
    if (label !== row.shown) {
      row.shown = label;
      drawEffectRow(entity, row);
    }
    if (row.text) {
      // Sit under the burn label when both are up.
      row.text.y = footBurns.has(entity) ? 4 + combatTextPrefs().baseSize * 2.2 : 4;
    }
  }
  if (effectRows.size) effectRaf = window.requestAnimationFrame(tickEffects);
}

function drawEffectRow(entity: EntityLike, row: EffectRow): void {
  if (!row.shown) {
    if (row.text) row.text.visible = false;
    return;
  }
  if (row.text) {
    refreshFloaterText(row.text, row.shown);
    row.text.visible = true;
    return;
  }
  const w = host();
  const Text = w.PIXI?.Text;
  if (typeof Text !== "function" || typeof entity.addChild !== "function") return;
  const q = textQuality();
  const text = new Text(
    row.shown,
    combatTextStylePatch(floatTextTint("stun"), combatTextPrefs().baseSize * q * 0.9),
  ) as FloaterText;
  text.roundPixels = false;
  text.anchor?.set?.(0.5, 0);
  if (w.use_layers && w.text_layer) text.parentGroup = text.displayGroup = w.text_layer;
  else if (w.text_layer) text.displayGroup = w.text_layer;
  setScale(text, q > 1 ? 1 / q : 1);
  entity.addChild(text);
  row.text = text;
}

function spawnOnEntity(
  message: string,
  entity: EntityLike,
  args?: DTextArgs,
): void {
  const w = host();
  if (w.no_graphics || w.paused || entity._destroyed) return;
  watchEffects(entity);
  if (
    w.pixel_fonts &&
    typeof w.pixel_fonts.defer === "function" &&
    w.pixel_fonts.defer(message, () => spawnOnEntity(message, entity, args))
  ) {
    return;
  }
  if (w.mode && w.mode.dom_tests_pixi) return;

  const msg = String(message ?? "");
  // Stock "BURN" proc label — the orange 🔥 ticks already say it.
  if (isBurnProcLabel(msg)) return;
  let colorName = resolveColorName(args);
  const channel = floaterChannel(colorName, args?.kind);
  if (!shouldShowChannel(channel)) return;

  const prefs = combatTextPrefs();
  const now = performance.now();
  const offTarget = isOffTargetEntity(entity);
  const parsedAmt = parseAmountFromMessage(msg);
  const critish = isCritish(colorName, args, msg);
  let smallHit = false;
  let hitAvg = 0;
  const burnTick =
    channel === "damage" && parsedAmt > 0
      ? takePendingBurnTick(entity, parsedAmt, now)
      : null;
  if (burnTick) {
    // No per-tick head spam: one animated label under the feet.
    if (prefs.burnFootLabel) addFootBurn(entity, burnTick.damage, burnTick.intensity);
    else {
      spawnOnEntityFresh(msg, entity, { ...args, color: "burn", kind: "burn" }, {
        offTarget,
        burnIntensity: burnTick.intensity,
      });
    }
    return;
  }
  if (channel === "damage" && parsedAmt > 0) {
    if (prefs.hideHitsThreshold > 0 && parsedAmt < prefs.hideHitsThreshold) {
      return;
    }
    const avgState = pushEntityHitAvg(entity, parsedAmt, now);
    hitAvg = avgState.avg;
    // Burn size tracks intensity; don't also shrink as a "small dig".
    smallHit = burnTick
      ? false
      : isCombatTextSmallHit(parsedAmt, hitAvg, critish);
  }

  // AL order: crit label (`2X`) then damage (`-288`) in the same draw_trigger.
  if (isCritMultiplierLabel(msg) && colorName === "crit") {
    stashPendingCrit(entity, msg.trim(), args);
    return;
  }

  const parsed = parseMergeableFloater(msg);
  const pending = pendingCritByEntity.get(entity);
  if (
    parsed &&
    parsed.amount < 0 &&
    pending &&
    now - pending.atMs <= CRIT_PAIR_WINDOW_MS
  ) {
    clearPendingCrit(entity);
    const critHit = takePendingHit(entity, parsed.amount, false, now);
    const critColor = classDamageColor(critHit.source);
    const critBlast =
      critHit.source?.type === "character" ? packBlast(critHit.blast) : undefined;
    if (critBlast && !critBlast.splash) {
      // Cleave rolls crit per mob: pull this one out of the total; it gets its own crit number below.
      const k = entityKey(entity);
      const amt = critBlast.targets.get(k);
      if (amt != null) {
        critBlast.targets.delete(k);
        critBlast.total -= amt;
        if (critBlast.text) showBlastHeadline(critBlast, critColor, now, isMe(critHit.source));
      }
    } else if (critBlast) {
      // Splash reuses the primary's def, so def.crit carries to every splash target.
      // Splash crits wear the crit gradient; cleave rolls crit per target, so it doesn't.
      showBlastHeadline(critBlast, critColor || "crit", now, isMe(critHit.source), critBlast.splash);
      if (critBlast.text && !critBlast.text.__ecuCombat?.critBg) {
        attachCritLabel(critBlast.text, pending.label);
      }
      return;
    }
    // Number flies as a crit in the attacker's class colour, `2X` behind it.
    const critText = spawnOnEntityFresh(
      msg,
      entity,
      {
        ...args,
        color: critColor || "crit",
        scale: 1.65,
        size: args?.size || pending.args?.size || "huge",
        kind: "crit",
      },
      {
        offTarget,
        smallHit,
        hitAvg,
        mine: isMe(critHit.source),
      },
    );
    if (critText) attachCritLabel(critText, pending.label);
    return;
  }

  // Player-landed hits wear the attacker's class tint; mob hits stay white.
  const src = resolveHitSource(entity, msg, colorName, args, now);
  colorName = src.colorName;
  args = src.args;
  const icon = src.icon;
  if (src.blast) {
    // Compact: the pack total replaces every per-mob number.
    showBlastHeadline(src.blast, colorName, now, src.mine);
    return;
  }
  const mine = src.mine;
  if (tryMergeClump(entity, msg, colorName, args, now, hitAvg, icon, mine)) return;

  const fresh = spawnOnEntityFresh(msg, entity, args, {
    icon,
    mine,
    offTarget,
    smallHit,
    hitAvg,
  });
  if (fresh && src.glitter) attachSparkles(fresh);
}

/** Sparkle spots around a heal number (local px, before the number's scale). */
const SPARKLE_SPOTS: [number, number][] = [
  [-0.55, -0.9],
  [0.55, -0.75],
  [-0.35, -0.1],
  [0.6, -0.05],
];

/** A few twinkling ✦ around priest / ranger heals. */
function attachSparkles(number: FloaterText): void {
  const meta = number.__ecuCombat;
  const Text = host().PIXI?.Text;
  if (!meta || typeof Text !== "function" || typeof number.addChild !== "function") return;
  if (!combatTextPrefs().healIcons) return;
  const q = textQuality();
  const bounds = number.getLocalBounds?.() as { width?: number; height: number } | undefined;
  const w = bounds?.width ?? combatTextPrefs().baseSize * q * 2;
  const h = bounds?.height ?? combatTextPrefs().baseSize * q;
  const style = combatTextStylePatch(0xfff7c8, combatTextPrefs().baseSize * q * 0.7);
  // Soft glow so each star flashes rather than just blinking.
  style.dropShadowColor = "#fff3b0";
  style.dropShadowBlur = 6;
  style.dropShadowDistance = 0;
  style.dropShadowAlpha = 1;
  const sparkles: { text: FloaterText; phase: number }[] = [];
  for (let i = 0; i < SPARKLE_SPOTS.length; i++) {
    const [fx, fy] = SPARKLE_SPOTS[i]!;
    const s = new Text(i % 2 ? "✧" : "✦", style) as FloaterText;
    s.roundPixels = false;
    s.anchor?.set?.(0.5, 0.5);
    s.x = fx * w;
    s.y = fy * h;
    s.alpha = 0;
    number.addChild?.(s);
    sparkles.push({ text: s, phase: i * 1.7 });
  }
  meta.sparkles = sparkles;
}

/** Staggered twinkle: each sparkle flashes and shrinks on its own beat. */
function twinkleSparkles(sparkles: { text: FloaterText; phase: number }[], ageMs: number): void {
  for (const sp of sparkles) {
    // Sharpened pulse: short bright flashes with a twist, not a slow fade.
    const v = Math.max(0, Math.sin(ageMs / 70 + sp.phase)) ** 2;
    sp.text.alpha = v;
    setScale(sp.text, 0.4 + 0.9 * v);
    sp.text.rotation = v * 0.6;
  }
}

function spawnOnMap(
  message: string,
  x: number,
  y: number,
  args?: DTextArgs,
): void {
  const w = host();
  if (w.no_graphics || w.paused) return;
  if (
    w.pixel_fonts &&
    typeof w.pixel_fonts.defer === "function" &&
    w.pixel_fonts.defer(message, () => spawnOnMap(message, x, y, args))
  ) {
    return;
  }
  if (w.mode && w.mode.dom_tests_pixi) return;

  const msg = String(message ?? "");
  if (isBurnProcLabel(msg)) return;
  const channel = floaterChannel(resolveColorName(args), args?.kind);
  if (!shouldShowChannel(channel)) return;
  const now = performance.now();
  const src = resolveHitSource(null, msg, resolveColorName(args), args, now);
  const colorName = src.colorName;
  args = src.args;
  const icon = src.icon;

  // Map-space rapid merge by lane + nearby position.
  const parsed = parseMergeableFloater(msg);
  if (parsed) {
    for (const live of orphanFloaters) {
      const meta = live.__ecuCombat;
      if (!meta) continue;
      if (!sameFloaterMergeLane(meta.color, colorName)) continue;
      if (meta.icon !== icon) continue;
      if (meta.blastCount != null) continue;
      if (typeof meta.mergeAmount !== "number") continue;
      const age = now - meta.bornAt;
      if (age < 0 || age > mergeWindowMs()) continue;
      const dx = meta.followX - x;
      const dy = meta.followY - y;
      if (dx * dx + dy * dy > 18 * 18) continue;
      const prevShown = shownMergeTotal(meta, now);
      meta.mergeAmount += parsed.amount;
      meta.bornAt = bumpFloaterBornAtOnMerge(
        meta.bornAt,
        now,
        meta.lifeMs,
      );
      bringToFront(
        live,
        floaterChannel(colorName, args?.kind) === "heal" ? HEAL_Z_BOOST : 0,
      );
      pushEntityHitAvg(null, Math.abs(parsed.amount), now);
      startMergeTransition(meta, prevShown, parsed.amount, now);
      live.alpha = meta.alphaMul;
      return;
    }
  }

  const mapAmt = parseAmountFromMessage(msg);
  let mapHitAvg = 0;
  if (floaterChannel(colorName, args?.kind) === "damage" && mapAmt > 0) {
    mapHitAvg = pushEntityHitAvg(null, mapAmt, now).avg;
  }
  const text = createFloaterText(msg, colorName, args, {
    crowd: orphanFloaters.size,
    hitAvg: mapHitAvg,
    icon,
  });
  if (!text || !text.__ecuCombat) return;

  let yy = y;
  if (typeof args?.y === "number") yy -= args.y;
  if (typeof args?.offset === "number") yy += args.offset;

  const meta = text.__ecuCombat;
  meta.followX = x;
  meta.followY = yy;

  addOrphanFloater(text, args?.parent || w.map);

  if (args?.s && typeof w.sfx === "function") {
    w.sfx(args.s, text.x, text.y);
  }
}

function addOrphanFloater(
  text: FloaterText,
  parent: { addChild?: (c: FloaterText) => void } | undefined,
): void {
  const meta = text.__ecuCombat;
  if (!meta) return;
  text.x = meta.followX + meta.jitterX;
  text.y = meta.followY;
  setScale(text, meta.baseScale * meta.qualityScale);
  parent?.addChild?.(text);
  orphanFloaters.add(text);
  ensureOrphanTicker();
}

/** World centre of a blast's targets, plus the highest head among them. */
function blastCentroid(g: BlastGroup): { x: number; y: number; top: number } | null {
  let sx = 0;
  let sy = 0;
  let top = Infinity;
  let n = 0;
  g.targets.forEach((_amt, id) => {
    const ent = findEntityById(id) as EntityLike | undefined;
    if (!ent) return;
    const p = entityWorldXY(ent);
    sx += p.x;
    sy += p.y;
    top = Math.min(top, p.y - ((ent.aheight || ent.height || 20) as number));
    n += 1;
  });
  if (!n) return null;
  return { x: sx / n, y: sy / n, top };
}

/** -1 / +1: side of the pack away from the attacker; 0 if attacker unknown or right above/below. */
function awayFromAttacker(hid: string, packX: number): -1 | 1 | 0 {
  const attacker = findEntityById(hid) as EntityLike | undefined;
  if (!attacker) return 0;
  const dx = packX - entityWorldXY(attacker).x;
  if (Math.abs(dx) < 8) return 0;
  return dx > 0 ? 1 : -1;
}

/** Big `-48,210 ×12` over the pack; later hits of the same blast count it up. */
function showBlastHeadline(
  g: BlastGroup,
  color: string | undefined,
  nowMs: number,
  mine?: boolean,
  critStyle?: boolean,
): void {
  const count = g.targets.size;
  const liveMeta = g.text?.__ecuCombat;
  if (critStyle && g.text && liveMeta && !liveMeta.critStyled) {
    // Total already up without crit chrome (e.g. a non-crit hit drew first): swap it in.
    g.text.style = combatTextStylePatch(floatTextTint(color), combatTextPrefs().baseSize * textQuality(), true);
    liveMeta.critStyled = true;
  }
  const total = -g.total;
  const live = g.text?.__ecuCombat;
  if (g.text && live && orphanFloaters.has(g.text)) {
    if (live.blastCount === count && live.mergeAmount === total) return;
    const prev = shownMergeTotal(live, nowMs);
    live.mergeAmount = total;
    live.blastCount = count;
    startMergeTransition(live, prev, 0, nowMs);
    bringToFront(g.text, BLAST_Z_BOOST);
    return;
  }
  const c = blastCentroid(g);
  if (!c) return;
  const args: DTextArgs = { color, kind: "blast", scale: BLAST_HEADLINE_SCALE };
  const icon = combatTextPrefs().healIcons ? g.icon : undefined;
  const text = createFloaterText(formatBlastFloater(total, count), color, args, {
    mine,
    critStyle,
    icon,
  });
  const meta = text?.__ecuCombat;
  if (!text || !meta) return;
  meta.followX = c.x;
  meta.followY = c.top - 10;
  const motion = combatTextPrefs().blastMotion;
  if (motion === "pinned") {
    // Holds over the pack while it counts up; drifts up a hair so it still feels alive.
    meta.arcXDist = 0;
    meta.arcShape = { arcTop: 8, arcBottom: 0, diagonal: true };
  } else if (motion === "away") {
    const away = awayFromAttacker(g.hid, c.x);
    if (away) meta.arcXDist = away * Math.abs(meta.arcXDist);
  }
  meta.mergeAmount = total;
  meta.blastCount = count;
  meta.critStyled = !!critStyle;
  // Count up from zero as it lands.
  startMergeTransition(meta, 0, 0, nowMs);
  bringToFront(text, BLAST_Z_BOOST);
  addOrphanFloater(text, host().map);
  g.text = text;
}

function tickOrphans(nowMs: number): void {
  if (orphanFloaters.size === 0) return;
  const dead: FloaterText[] = [];
  for (const text of orphanFloaters) {
    if (applyMotion(text, nowMs)) dead.push(text);
  }
  for (let i = 0; i < dead.length; i++) orphanFloaters.delete(dead[i]!);
}

function ensureOrphanTicker(): void {
  if (orphanRaf) return;
  const loop = () => {
    orphanRaf = 0;
    tickOrphans(performance.now());
    if (orphanFloaters.size > 0) {
      orphanRaf = window.requestAnimationFrame(loop);
    }
  };
  orphanRaf = window.requestAnimationFrame(loop);
}

function wrappedDTextNew(
  message: string,
  entity: EntityLike,
  args?: DTextArgs,
): void {
  if (!isCombatTextEnabled()) {
    stockDTextNew?.(message, entity, args);
    return;
  }
  spawnOnEntity(message, entity, args);
}

function wrappedDText(
  message: string,
  x: unknown,
  y?: unknown,
  args?: DTextArgs,
): void {
  if (!isCombatTextEnabled()) {
    stockDText?.(message, x, y, args);
    return;
  }
  const w = host();
  if (w.mode && w.mode.dom_tests_pixi) return;
  if (w.no_graphics || w.paused) return;
  if (isObject(x) && (x as EntityLike)._destroyed) return;
  if (w.socket !== hitSynthSocket) tryBindHitSynth();

  if (isObject(x)) {
    const entity = x as EntityLike;
    // Match stock: entity + use_new_d_texts → d_text_new; otherwise still
    // prefer entity parenting so floaters follow the target (Prism SCT).
    if (entity.type && w.mode && w.mode.use_new_d_texts) {
      wrappedDTextNew(message, entity, (y as DTextArgs) || undefined);
      return;
    }
    if (typeof entity.addChild === "function") {
      spawnOnEntity(message, entity, (y as DTextArgs) || undefined);
      return;
    }
    // Point-like `{x,y}` (e.g. avoid crumb) — map space.
    const gx =
      typeof w.get_x === "function"
        ? w.get_x(entity)
        : typeof entity.real_x === "number"
          ? entity.real_x
          : typeof entity.x === "number"
            ? entity.x
            : 0;
    const gy =
      typeof w.get_y === "function"
        ? w.get_y(entity)
        : typeof entity.real_y === "number"
          ? entity.real_y
          : typeof entity.y === "number"
            ? entity.y
            : 0;
    const h = (entity.aheight || entity.height || 14) as number;
    let yy = gy - h - ((entity.hp_bar && 15) || 2);
    if (entity.mscale === 2) yy += 14;
    spawnOnMap(message, gx, yy, (y as DTextArgs) || undefined);
    return;
  }

  spawnOnMap(
    message,
    typeof x === "number" ? x : 0,
    typeof y === "number" ? y : 0,
    args,
  );
}

function wrappedStepDTexts(entity: EntityLike, add?: number): void {
  if (!entity || !entity.texts || !entity.texts.length) return;

  const now = performance.now();
  const toRemove: number[] = [];
  let hasStock = false;

  for (let i = 0; i < entity.texts.length; i++) {
    const text = entity.texts[i];
    if (!text) continue;
    if (text.__ecuCombat) {
      if (text.__ecuCombat.pinned) {
        // Map-pinned: the orphan ticker animates it; forget it once it's gone.
        if (!orphanFloaters.has(text)) toRemove.push(i);
      } else if (applyMotion(text, now)) {
        toRemove.push(i);
      }
      continue;
    }
    hasStock = true;
  }

  for (let i = toRemove.length - 1; i >= 0; i--) {
    entity.texts.splice(toRemove[i]!, 1);
  }

  if (hasStock && stockStepDTexts) {
    // Stock step mutates + may destroy remaining non-ECU texts.
    stockStepDTexts(entity, add);
  }
}

function isOurDText(fn: unknown): boolean {
  return fn === wrappedDText;
}

function isOurDTextNew(fn: unknown): boolean {
  return fn === wrappedDTextNew;
}

function isOurStep(fn: unknown): boolean {
  return fn === wrappedStepDTexts;
}

function tryBind(): boolean {
  const w = host();
  let bound = false;

  if (typeof w.d_text === "function") {
    if (isOurDText(w.d_text)) {
      stockDText = w.__ecuDTextStock || stockDText;
      bound = true;
    } else {
      stockDText = w.d_text;
      w.__ecuDTextStock = w.d_text;
      w.d_text = wrappedDText;
      bound = true;
    }
  }

  if (typeof w.d_text_new === "function") {
    if (isOurDTextNew(w.d_text_new)) {
      stockDTextNew = w.__ecuDTextNewStock || stockDTextNew;
    } else {
      stockDTextNew = w.d_text_new;
      w.__ecuDTextNewStock = w.d_text_new;
      w.d_text_new = wrappedDTextNew;
    }
    bound = true;
  }

  if (typeof w.step_d_texts === "function") {
    if (isOurStep(w.step_d_texts)) {
      stockStepDTexts = w.__ecuStepDTextsStock || stockStepDTexts;
    } else {
      stockStepDTexts = w.step_d_texts;
      w.__ecuStepDTextsStock = w.step_d_texts;
      w.step_d_texts = wrappedStepDTexts;
    }
    bound = true;
  }

  return bound && typeof w.d_text === "function";
}

function reassertWrap(): void {
  const w = host();
  if (typeof w.d_text === "function" && !isOurDText(w.d_text)) tryBind();
  if (typeof w.d_text_new === "function" && !isOurDTextNew(w.d_text_new)) {
    tryBind();
  }
  if (typeof w.step_d_texts === "function" && !isOurStep(w.step_d_texts)) {
    tryBind();
  }
  tryBindHitSynth();
}

function fullyBound(): boolean {
  const w = host();
  return (
    typeof w.d_text === "function" &&
    isOurDText(w.d_text) &&
    typeof w.step_d_texts === "function" &&
    isOurStep(w.step_d_texts)
  );
}

function emitSyntheticFloaters(data: HitLike): void {
  if (!isCombatTextEnabled()) return;
  const w = host();
  if (w.no_graphics || w.paused) return;
  const crumbs = syntheticFloatersFromHit(data);
  if (!crumbs.length) return;
  const dText = w.d_text;
  if (typeof dText !== "function") return;

  for (let i = 0; i < crumbs.length; i++) {
    const crumb = crumbs[i]!;
    const ent = findEntityById(crumb.targetId) as EntityLike | undefined;
    if (!ent || typeof ent.addChild !== "function" || ent._destroyed) continue;
    let text = crumb.text;
    if (crumb.kind === "lifesteal") {
      // Only what actually refills HP; at full HP lifesteal does nothing.
      const me = ent as EntityLike & { hp?: number; max_hp?: number };
      const missing =
        typeof me.hp === "number" && typeof me.max_hp === "number" ? me.max_hp - me.hp : 0;
      if (!(missing > 0)) continue;
      text = "+" + Math.min(parseAmountFromMessage(text), Math.round(missing));
    }
    dText(text, ent, {
      color: crumb.color,
      kind: crumb.kind,
    });
  }
}

function onHitSynthetic(data: HitLike): void {
  pruneStaleHitState(performance.now());
  // Disabled: stock d_text never consumes stashes, so don't make any.
  if (!isCombatTextEnabled()) return;
  // Stash before draw_trigger so the matching stock d_text can tint/scale.
  stashPendingBurnTick(data);
  stashPendingHit(data);
  const w = host();
  const run = () => emitSyntheticFloaters(data);
  // Match stock hit FX timing (same draw_trigger as d_text damage).
  if (typeof w.draw_trigger === "function") w.draw_trigger(run);
  else run();
}

function tryBindHitSynth(): boolean {
  const w = host();
  const socket = w.socket;
  if (!socket || typeof socket.on !== "function") return false;
  if (socket === hitSynthSocket) return true;
  socket.on("hit", onHitSynthetic);
  // Run before stock's hit handler so the attacker is stashed before its d_text.
  const cbs = (socket as { _callbacks?: Record<string, unknown[]> })._callbacks?.["$hit"];
  if (Array.isArray(cbs) && cbs[cbs.length - 1] === onHitSynthetic) {
    cbs.pop();
    cbs.unshift(onHitSynthetic);
  }
  hitSynthSocket = socket;
  return true;
}

function ensureHarnessEntity(
  id: string,
  x = 0,
  y = 0,
): EntityLike | null {
  const existing = findEntityById(id) as EntityLike | undefined;
  if (existing && typeof existing.addChild === "function") return existing;

  const w = host();
  const PIXI = w.PIXI as
    | {
        Container?: new () => {
          addChild?: (c: FloaterText) => void;
          position?: { set?: (xx: number, yy: number) => void };
        };
      }
    | undefined;
  if (typeof PIXI?.Container !== "function") return null;

  const node = new PIXI.Container();
  const ent = node as unknown as EntityLike & {
    position?: { set?: (xx: number, yy: number) => void };
  };
  ent.id = id;
  ent.name = id;
  ent.texts = [];
  ent.real_x = x;
  ent.real_y = y;
  ent.x = x;
  ent.y = y;
  ent.aheight = 40;
  ent.position?.set?.(x, y);
  w.map?.addChild?.(ent as unknown as FloaterText);

  const bag = w.entities;
  if (bag && !Array.isArray(bag)) {
    (bag as Record<string, EntityLike>)[id] = ent;
  } else if (Array.isArray(bag)) {
    (bag as EntityLike[]).push(ent);
  } else {
    (w as { entities?: Record<string, EntityLike> }).entities = { [id]: ent };
  }
  return ent;
}

function installCombatTextApi(): void {
  const w = host();
  w.__ecuCombatText = {
    installed: true,
    getPrefs: () => combatTextPrefs(),
    patchPrefs: (partial) => {
      const next = normalizeCombatTextPrefs({
        ...combatTextPrefs(),
        ...partial,
      });
      patchSettings({ combatText: next });
      return next;
    },
    setEnabled: (on) => {
      patchSettings({ combatTextEnabled: !!on });
    },
    setFocusTarget: (id) => {
      const next = id == null || id === "" ? undefined : id;
      const ch = w.character as { target?: unknown } | undefined;
      if (ch) {
        ch.target = next;
        return;
      }
      (w as { character?: { target?: unknown } }).character = { target: next };
    },
    ensureEntity: ensureHarnessEntity,
    float: (text, targetId, args) => {
      const ent = ensureHarnessEntity(String(targetId));
      if (!ent) return;
      const dText = w.d_text;
      // Stock overload: d_text(msg, entity, args) — third arg is args.
      if (typeof dText === "function") dText(text, ent, args as unknown as number);
      else spawnOnEntity(text, ent, args);
    },
  };
}

/** Install once: wrap stock d_text / step_d_texts when they appear. */
export function installCombatText(): void {
  if (installed) return;
  installed = true;
  const w = host();
  w.__ecuCombatTextInstalled = true;
  installCombatTextApi();

  tryBind();
  tryBindHitSynth();
  reassertId = window.setInterval(reassertWrap, 5000);

  if (!fullyBound()) {
    const started = Date.now();
    pollId = window.setInterval(() => {
      tryBind();
      if (fullyBound() || Date.now() - started > 60000) {
        if (pollId != null) {
          window.clearInterval(pollId);
          pollId = null;
        }
      }
    }, 250);
  }

  if (!hitSynthSocket) {
    const started = Date.now();
    socketPollId = window.setInterval(() => {
      if (tryBindHitSynth() || Date.now() - started > 60000) {
        if (socketPollId != null) {
          window.clearInterval(socketPollId);
          socketPollId = null;
        }
      }
    }, 250);
  }
}

/** Stash sizes — tests and console leak checks. */
export function __combatTextStashSizes(): { hits: number; burns: number; blasts: number } {
  return {
    hits: pendingHitsByTarget.size,
    burns: pendingBurnByTarget.size,
    blasts: blastByAttacker.size,
  };
}

/** Test / harness reset. */
export function __resetCombatTextForTests(): void {
  const w = host();
  if (isOurDText(w.d_text) && stockDText) w.d_text = stockDText;
  if (isOurDTextNew(w.d_text_new) && stockDTextNew) {
    w.d_text_new = stockDTextNew;
  }
  if (isOurStep(w.step_d_texts) && stockStepDTexts) {
    w.step_d_texts = stockStepDTexts;
  }
  stockDText = null;
  stockDTextNew = null;
  stockStepDTexts = null;
  delete w.__ecuDTextStock;
  delete w.__ecuDTextNewStock;
  delete w.__ecuStepDTextsStock;
  delete w.__ecuCombatTextInstalled;
  delete w.__ecuCombatText;
  if (pollId != null) {
    window.clearInterval(pollId);
    pollId = null;
  }
  if (reassertId != null) {
    window.clearInterval(reassertId);
    reassertId = null;
  }
  if (orphanRaf) {
    window.cancelAnimationFrame(orphanRaf);
    orphanRaf = 0;
  }
  if (effectRaf) {
    window.cancelAnimationFrame(effectRaf);
    effectRaf = 0;
  }
  effectRows.clear();
  if (socketPollId != null) {
    window.clearInterval(socketPollId);
    socketPollId = null;
  }
  const sock = hitSynthSocket as CombatTextHost["socket"];
  if (sock && typeof sock.off === "function") {
    sock.off("hit", onHitSynthetic);
  }
  hitSynthSocket = null;
  orphanFloaters.clear();
  floaterSeq = 0;
  pendingCritFlushSeq = 0;
  globalHitAvg = { avg: 0, n: 0, atMs: 0 };
  pendingBurnByTarget.clear();
  pendingHitsByTarget.clear();
  blastByAttacker.clear();
  footBurns.forEach((fb, ent) => removeFootBurn(ent, fb));
  if (footBurnRaf) {
    window.cancelAnimationFrame(footBurnRaf);
    footBurnRaf = 0;
  }
  installed = false;
}
