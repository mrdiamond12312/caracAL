import { directionOf, drawSprite, getImage, isReady, spriteHeight } from '@/utils/sprites';

import type { TAnchor } from './ecuCombatText';

/**
 * The client's visual effects that hang off entities and the map: attack facing and weapon swing,
 * start_animation / start_emblem / play_map_effect / d_line (functions.js, entity_animations.js).
 */

type TAnim = { name: string; start: number; mode?: 'stun'; once?: boolean };
type TEmblem = { name: string; start: number; frames: number };
type TPose = { direction?: number; until: number; attackAt: number; nudge: number; source?: string };
type TMapEffect = { name: string; x: number; y: number; start: number };
type TFade = { kind: 'magiport' | 'blink' | 'town' | 'appear'; start: number };
type TLine = { x1: number; y1: number; x2: number; y2: number; color: string; size: number; start: number };

// the client's d_line palette
const LINE_COLORS: Record<string, [string, number]> = {
  attack: ['#980b00', 1],
  heal: ['#e08593', 1],
  burst: ['#428fae', 3],
  supershot: ['#9b172e', 2],
  reflect: ['#8a4aa2', 2],
  gold: ['#ffd700', 1],
  item: ['#3ea2b3', 1],
  cx: ['#DC8BD4', 1],
  mana: ['#3A62CE', 1],
  mluck: ['#9BF984', 1],
};
const LINE_MS = 220;
const ATTACK_FACING_MS = 1000;
// fx.attack steps once a frame, ten steps make a swing
const SWING_STEP_MS = 16.6;
const EMBLEM_ALPHAS = [0.2, 0.33, 0.66, 0.77, 0.88, 0.95, 1];
const EMBLEM_LIST = [...EMBLEM_ALPHAS, ...[...EMBLEM_ALPHAS].reverse()];
const ASPEED: Record<string, number> = { fast: 0.8, mild: 1.4, slow: 3 };

/** animation frame width/height from its strip */
const animFrame = (name: string) => {
  const def = G.animations[name];
  if (!def) return undefined;
  const image = getImage(def.file);
  if (!isReady(image)) return undefined;
  return { def, image, width: Math.floor(image.naturalWidth / def.frames), height: image.naturalHeight };
};

export const createFx = () => {
  const anims = new Map<string, TAnim[]>();
  const emblems = new Map<string, TEmblem[]>();
  const poses = new Map<string, TPose>();
  const fades = new Map<string, TFade>();
  let effects: TMapEffect[] = [];
  let lines: TLine[] = [];

  const startAnim = (id: string, name: string, args: Omit<TAnim, 'name' | 'start'> = {}) => {
    if (!G.animations[name]) return;
    const list = anims.get(id) ?? [];
    const running = list.find((anim) => anim.name === name);
    // the client restarts a running one instead of stacking it
    if (running) running.start = Date.now();
    else list.push({ name, start: Date.now(), ...args });
    anims.set(id, list);
  };

  const stopAnim = (id: string, name: string) =>
    anims.set(id, (anims.get(id) ?? []).filter((anim) => anim.name !== name));

  const hasAnim = (id: string, name: string) => !!anims.get(id)?.some((anim) => anim.name === name);

  const startEmblem = (id: string, name: string, frames = 225) => {
    const list = (emblems.get(id) ?? []).filter((emblem) => emblem.name !== name);
    list.push({ name, start: Date.now(), frames });
    emblems.set(id, list);
  };

  const mapEffect = (name: string, x: number, y: number, delay = 0) =>
    G.animations[name] && effects.push({ name, x, y, start: Date.now() + delay });

  const line = (from: TAnchor, to: TAnchor, color = 'attack') => {
    const [stroke, size] = LINE_COLORS[color] ?? [color, 1];
    lines.push({ x1: from.x, y1: from.y - 2, x2: to.x, y2: to.y - 2, color: stroke, size, start: Date.now() });
  };

  /** direction_logic + attack_animation_logic + animate_weapon, on a socket `action` */
  const attack = (id: string, from: TAnchor, to: { x: number; y: number }, source?: string) => {
    const angle = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
    const now = Date.now();
    poses.set(id, {
      direction: directionOf(angle),
      until: now + ATTACK_FACING_MS,
      attackAt: now,
      nudge: from.isCharacter ? 3.5 : 1.5,
      source,
    });
  };

  /**
   * game.js player_effects_logic: a fishing, mining or pickpocket channel restarts the weapon
   * swing whenever none runs, without turning or nudging the body.
   * @returns true when a new swing started
   */
  const channelSwing = (id: string) => {
    const state = poses.get(id);
    const now = Date.now();
    if (state && now - state.attackAt < 10 * SWING_STEP_MS) return false;
    poses.set(id, { until: now + 10 * SWING_STEP_MS, attackAt: now, nudge: 0 });
    return true;
  };

  /**
   * @returns the facing, body nudge and weapon swing step the client would show now
   */
  const pose = (id: string, moving?: boolean) => {
    const state = poses.get(id);
    const now = Date.now();
    if (!state || now > state.until) return undefined;
    const age = now - state.attackAt;
    const swing = Math.floor(age / SWING_STEP_MS);
    // pushed 2m toward the target, back m at 60ms, home at 120ms
    const push = age < 60 ? 2 * state.nudge : age < 120 ? state.nudge : 0;
    const dir = state.source === 'partyheal' ? 0 : state.direction;
    if (dir === undefined) return { direction: undefined, swing: swing < 10 ? swing : undefined, dx: 0, dy: 0 };
    const dx = dir === 1 ? -push : dir === 2 ? push : 0;
    const dy = dir === 0 ? push : dir === 3 ? -push : 0;
    return {
      // a walker turns back to its path, the client's "soft" set_direction
      direction: moving && age > 240 ? undefined : state.direction,
      swing: swing < 10 ? swing : undefined,
      dx,
      dy,
    };
  };

  /** fade_out_magiport / fade_out_blink: start once, hold the end state until stopped */
  const startFade = (id: string, kind: TFade['kind']) =>
    fades.get(id)?.kind !== kind && fades.set(id, { kind, start: Date.now() });
  const stopFade = (id: string) => fades.delete(id);

  /**
   * @returns alpha and size change the entity is drawn with: magiport shrinks 1px a 16ms step
   * while fading, blink stretches 1px a 30ms step
   */
  const look = (id: string, s?: API.TConditions) => {
    let alpha = s?.invis ? 0.5 : s?.phasedout ? 0.8 : 1;
    let grow = 0;
    const fade = fades.get(id);
    // game.js alpha_logic: town() fades to half by 0.0025 a frame, a teleport arrival rises from half by 0.05
    if (fade?.kind === 'town') alpha = Math.max(0.5, 1 - 0.0025 * ((Date.now() - fade.start) / 16.6));
    else if (fade?.kind === 'appear') alpha = Math.min(1, 0.5 + 0.05 * ((Date.now() - fade.start) / 16.6));
    else if (fade?.kind === 'magiport') {
      const step = Math.min(15, Math.floor((Date.now() - fade.start) / 16));
      (alpha -= 0.05 * step), (grow = -step);
    } else if (fade?.kind === 'blink') {
      const step = Math.min(10, Math.floor((Date.now() - fade.start) / 30));
      (alpha -= 0.1 * step), (grow = step);
    }
    return { alpha: Math.max(0, alpha), grow, shrinkWidth: fade?.kind === 'magiport' };
  };

  /** emblems ring the feet, under the body */
  const drawUnder = (ctx: CanvasRenderingContext2D, id: string, anchor: TAnchor) => {
    const list = emblems.get(id);
    if (!list) return;
    const now = Date.now();
    emblems.set(
      id,
      list.filter((emblem) => {
        const left = emblem.frames - Math.floor((now - emblem.start) / 60);
        if (left <= 0) return false;
        ctx.globalAlpha = 0.33 * EMBLEM_LIST[left % EMBLEM_LIST.length];
        // centre anchor at 6px above the feet
        drawSprite(ctx, emblem.name, 0, 0, anchor.x - 0.5, anchor.y - 6 + spriteHeight(emblem.name) / 2);
        ctx.globalAlpha = 1;
        return true;
      }),
    );
  };

  /** start_animation sprites, children of the entity drawn over it */
  const drawOver = (ctx: CanvasRenderingContext2D, id: string, anchor: TAnchor) => {
    const list = anims.get(id);
    if (!list?.length) return;
    const now = Date.now();
    anims.set(
      id,
      list.filter((anim) => {
        const art = animFrame(anim.name);
        if (!art) return true;
        const { def, image, width: fw, height: fh } = art;
        const continuous = def.continuous || anim.mode === 'stun';
        const step = (ASPEED[def.aspeed] ?? 2) * 16.5;
        const frame = Math.floor((now - anim.start) / step);
        if (frame >= def.frames && (!continuous || anim.once)) return false;
        // functions.js start_animation's sizing, branch for branch: a continuous one keeps
        // its strip's own width and only takes 95% of the body's height
        const W = anchor.w;
        const H = anchor.h;
        let w = fw;
        let h = fh;
        let y = 0;
        if (anim.mode === 'stun') (w = Math.round((W * 2) / 3)), (h = Math.round(H / 3)), (y = -H + 8);
        if (def.exact || def.bubble) {
          // the strip's own size
        } else if (def.continuous) h = Math.round(H * 0.95);
        else if (def.proportional) {
          if ((fh * W) / fw > H) (h = H), (w = Math.ceil((fw * H) / fh));
          else (h = Math.ceil((fh * W) / fw)), (w = W);
        } else if (def.size) (w = Math.round(W * def.size)), (h = Math.round(H * def.size));
        else (w = W), (h = H);
        if (def.above) y = -H - (def.y || 0);
        else if (def.bubble) y = -27;
        else if (def.y) y = -def.y;
        ctx.globalAlpha = def.alpha || 0.5;
        ctx.drawImage(image, (frame % def.frames) * fw, 0, fw, fh, anchor.x - w / 2, anchor.y + y - h, w, h);
        ctx.globalAlpha = 1;
        return true;
      }),
    );
  };

  /** play_map_effect and d_line, above everything on the map */
  const drawMap = (ctx: CanvasRenderingContext2D) => {
    const now = Date.now();
    effects = effects.filter((effect) => {
      if (now < effect.start) return true;
      const art = animFrame(effect.name);
      if (!art) return true;
      const frame = Math.floor((now - effect.start) / 36);
      if (frame >= art.def.frames) return false;
      ctx.globalAlpha = 0.9;
      ctx.drawImage(
        art.image,
        frame * art.width,
        0,
        art.width,
        art.height,
        Math.round(effect.x - art.width / 2),
        Math.round(effect.y - art.height),
        art.width,
        art.height,
      );
      return true;
    });
    lines = lines.filter((item) => {
      const age = now - item.start;
      if (age > LINE_MS) return false;
      ctx.globalAlpha = Math.max(0, 1 - 0.08 * Math.floor(age / 20));
      ctx.strokeStyle = item.color;
      ctx.lineWidth = item.size;
      ctx.beginPath();
      ctx.moveTo(item.x1, item.y1);
      ctx.lineTo(item.x2, item.y2);
      ctx.stroke();
      return true;
    });
    ctx.globalAlpha = 1;
  };

  const clear = () => {
    anims.clear();
    emblems.clear();
    poses.clear();
    fades.clear();
    effects = [];
    lines = [];
  };

  return { channelSwing, startAnim, stopAnim, hasAnim, startEmblem, startFade, stopFade, look, mapEffect, line, attack, pose, drawUnder, drawOver, drawMap, clear };
};

export type TFxEngine = ReturnType<typeof createFx>;
