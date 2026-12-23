import { directionOf, drawSprite, getImage, isReady, spriteHeight, weaponSprite } from '@/utils/sprites';

import { drawBeam, type TBeam } from './beams';
import type { TAnchor } from './ecuCombatText';

/**
 * The client's visual effects that hang off entities and the map: attack facing and weapon swing,
 * start_animation / start_emblem / play_map_effect / d_line (functions.js, entity_animations.js).
 */

type TAnim = { name: string; start: number; mode?: 'stun'; once?: boolean };
type TEmblem = { name: string; start: number; frames: number };
type TPose = { direction?: number; until: number; attackAt: number; nudge: number; source?: string };
type TMapEffect = {
  name: string;
  x: number;
  y: number;
  start: number;
  /** effects that move: where and how big at `age`, undefined once over */
  path?: (age: number) => { frame: number; dy: number; grow?: number } | undefined;
};
type TPoint = { x: number; y: number };
type TStep = [dx: number, dy: number];
type TShift = { steps: TStep[]; stepMs: number; start: number };
type TTravel = { kind?: string; dx: number; dy: number; start: number; duration: number };
type TSpark = { id: string; start: number; dx: number; dy: number; spin: number; size: number; color: string };
type TSlam = { item: { name: string; level?: number }; angle: number; start: number };
/** a still copy of an entity fading out: skill clones, dash trails, the dead and the departed */
type TGhost = TPoint & {
  entity: API.TEntity;
  frame: number;
  direction: number;
  alpha: number;
  start: number;
  isGray?: boolean;
};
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
  warrior: ['#e07523', 3],
};
const LINE_MS = 220;
// the client's v_shake_i, v_shake_i2 and so on (functions.js): px steps that add up to none
const vertical = (...steps: number[]) => steps.map((dy): TStep => [0, dy]);
const SHAKES: Record<string, [stepMs: number, steps: TStep[]]> = {
  hard: [40, vertical(1, -1, 2, -2, 2, -2, 1, -1)],
  quick: [20, vertical(1, -1, 1, -1, 1, -1, 1, -1)],
  minor: [20, vertical(1, -1)],
  dive: [20, vertical(2, 1.5, 1.5, -2, -1, -1, -1)],
  jump: [40, vertical(1, 2, -2, -1)],
  sleep: [550, vertical(1, -1)],
  mojo: [33, [[3, 3], [-3, -3], [3, -3], [-3, 3], [-3, -3], [3, 3], [3, -3], [-3, 3]]],
  dash: [10, [[6, 4], [-6, -4], [-6, -4], [6, 4]]],
  flurry: [
    16,
    [[2, 2], [2, 2], [2, 2], [-6, -6], [0, 2], [0, 4], [4, 0], [2, 0], [0, -2], [0, -2], [0, -2], [-2, 0], [-2, 0], [-2, 0]],
  ],
};
const GHOST_FADE_PER_MS = 0.05 / 30;
const SPARK_COLORS = ['#00f33e', '#f4212b', '#f8f837', '#517df8', '#e14bf9', '#1ea4f9', '#6e1cf9', '#f7722d'];
const SPARK_MS = 170;
const SLAM_MS = 150;
const SHIELD_HIT_MS = 120;
const pickOne = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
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
  let beams: TBeam[] = [];
  const shifts = new Map<string, TShift>();
  const travels = new Map<string, TTravel>();
  const slams = new Map<string, TSlam>();
  const shieldHits = new Map<string, { color: string; start: number }>();
  let sparks: TSpark[] = [];
  let ghosts: TGhost[] = [];

  const shake = (id: string, kind: string) => {
    const [stepMs, steps] = SHAKES[kind];
    const order = kind === 'flurry' ? [...steps].sort(() => Math.random() - 0.5) : steps;
    shifts.set(id, { steps: order, stepMs, start: Date.now() });
  };
  const isShaking = (id: string) => shifts.has(id);

  /**
   * entity_animations.js update_entity_motion: an arrival or blink flies in from where it left
   * @returns ms until it lands
   */
  const travel = (id: string, motion: NonNullable<API.TEntity['motion']>) => {
    const { kind, dx, dy, duration = 300, delay = 0, age = 0 } = motion;
    travels.set(id, { kind, dx, dy, duration, start: Date.now() + delay - age });
    return Math.max(0, delay + duration - age);
  };
  const isTravelling = (id: string) => travels.has(id);

  /** @returns how far off its spot the entity is drawn: shakes and flights */
  const shiftOf = (id: string): TPoint => {
    const now = Date.now();
    let x = 0;
    let y = 0;
    const shift = shifts.get(id);
    if (shift) {
      const done = Math.floor((now - shift.start) / shift.stepMs) + 1;
      if (done > shift.steps.length) shifts.delete(id);
      else for (const [dx, dy] of shift.steps.slice(0, done)) (x += dx), (y += dy);
    }
    const flight = travels.get(id);
    if (flight) {
      const progress = Math.max(0, Math.min(1, (now - flight.start) / flight.duration));
      const left = 1 - progress;
      const lift = flight.kind === 'arrival' ? 32 : flight.kind === 'blink' ? 12 : 5;
      x += flight.dx * left * left;
      y += flight.dy * left - Math.sin(progress * Math.PI) * lift;
      if (progress === 1) travels.delete(id);
    }
    return { x, y };
  };

  const ghost = (copy: Omit<TGhost, 'start'>) => ghosts.push({ ...copy, start: Date.now() });

  /** @returns the copies still showing, with their alpha now */
  const liveGhosts = () => {
    const now = Date.now();
    const alphaOf = (copy: TGhost) => copy.alpha - (now - copy.start) * GHOST_FADE_PER_MS;
    ghosts = ghosts.filter((copy) => alphaOf(copy) > 0);
    return ghosts.map((copy) => ({ ...copy, alpha: alphaOf(copy) }));
  };

  const slam = (id: string, item: TSlam['item'], from: TPoint, to: TPoint) =>
    slams.set(id, { item, angle: Math.atan2(to.y - from.y, to.x - from.x), start: Date.now() });

  const shieldHit = (id: string, shield: string) =>
    shieldHits.set(id, { color: shield === 'mshield' ? '#75a7df' : '#ab91db', start: Date.now() });

  /** small_success: squares bursting out from behind the body */
  const celebrate = (id: string) => {
    for (let i = 0; i < 120; i++)
      sparks.push({
        id,
        start: Date.now() + Math.floor(i / 4) * 16,
        dx: pickOne([1, -1, 2, -2]),
        dy: pickOne([-0.5, 0, 1, 2, 3]),
        spin: pickOne([-0.2, 0.2, -0.4, 0.4]),
        size: pickOne([3, 5, 7]),
        color: pickOne(SPARK_COLORS),
      });
  };

  /** face a way without attacking, as fishing and mining start by doing */
  const face = (id: string, direction: number) =>
    poses.set(id, { direction, until: Date.now() + ATTACK_FACING_MS, attackAt: 0, nudge: 0 });

  /** the CSS filter standing in for the client's PIXI ones, undefined when it has none */
  const filterOf = (entity: API.TEntity) => {
    const s = entity.s ?? {};
    const list: string[] = [];
    const now = Date.now();
    if (s.deepfreezed) list.push('hue-rotate(36deg)');
    else if (s.frozen) list.push('hue-rotate(24deg)');
    else if (s.poisoned) list.push('hue-rotate(-24deg)');
    else if (s.cursed) list.push('hue-rotate(20deg)');
    if (s.phasedout) list.push('grayscale(1)');
    if (s.stoned) list.push('grayscale(1) brightness(0.6)');
    if (s.magiport) list.push('brightness(1.3)');
    if (s.fingered) list.push('drop-shadow(0 0 3px #934fb2)');
    const pzazz = entity.pzazz ?? 0;
    if (pzazz >= 4) {
      let [low, high] = [0.9, 1.2];
      if (pzazz > 50) [low, high] = [1.7, 1.9];
      else if (pzazz > 40) [low, high] = [1.5, 1.6];
      else if (pzazz > 25) [low, high] = [1.4, 1.5];
      else if (pzazz > 13) [low, high] = [1.3, 1.4];
      else if (pzazz > 6) [low, high] = [1.2, 1.3];
      // the client moves it 0.01 every third frame, there and back
      const wave = Math.abs(((now / 5000) % ((high - low) * 2)) - (high - low));
      list.push(`brightness(${(low + wave).toFixed(2)})`);
    }
    const hit = shieldHits.get(entity.id);
    if (hit && now - hit.start < SHIELD_HIT_MS) list.push(`drop-shadow(0 0 4px ${hit.color})`);
    else shieldHits.delete(entity.id);
    return list.length ? list.join(' ') : undefined;
  };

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

  /** assassin_smoke: a puff that rises and grows as it plays */
  const smoke = (name: string, x: number, y: number, delay = 0) =>
    G.animations[name] &&
    effects.push({
      name,
      x,
      y,
      start: Date.now() + delay,
      path: (age) => {
        const frame = Math.floor(age / 40);
        return frame < 12 ? { frame, dy: -3 * frame, grow: frame } : undefined;
      },
    });

  /** alchemy's coin, thrown 54px up */
  const coin = (x: number, y: number) =>
    effects.push({
      name: 'gold',
      x,
      y: y - 36,
      start: Date.now(),
      path: (age) => (age < 225 ? { frame: 0, dy: -54 * (age / 225) } : undefined),
    });

  /** confetti_shower, a longer one for the biggest wins */
  const confetti = (at: TPoint, isBig: boolean) => {
    const [times, every, count] = isBig ? [60, 150, 2] : [25, 200, 1];
    for (let i = 0; i < times * count; i++) {
      const x = at.x + Math.random() * 80 - 40;
      const y = at.y + Math.random() * 80 - 40;
      smoke('confetti', x, y, Math.floor(i / count) * every);
    }
  };

  const line = (from: TPoint, to: TPoint, color = 'attack', width = 1) => {
    const [stroke, size] = LINE_COLORS[color] ?? [color, width];
    lines.push({ x1: from.x, y1: from.y - 2, x2: to.x, y2: to.y - 2, color: stroke, size, start: Date.now() });
  };

  const beam = (started: TBeam) => beams.push(started);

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
    // a walker keeps facing its path, the client's "soft" set_direction
    const direction = moving ? undefined : state.direction;
    const dir = state.source === 'partyheal' ? 0 : state.direction;
    if (dir === undefined) return { direction: undefined, swing: swing < 10 ? swing : undefined, dx: 0, dy: 0 };
    const dx = dir === 1 ? -push : dir === 2 ? push : 0;
    const dy = dir === 0 ? push : dir === 3 ? -push : 0;
    return {
      direction,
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
    let alpha = s?.invis ? 0.5 : s?.phasedout ? 0.8 : s?.invincible ? 0.9 : 1;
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
    const now = Date.now();
    for (const spark of sparks) {
      if (spark.id !== id || now < spark.start) continue;
      const step = (now - spark.start) / 16;
      ctx.save();
      ctx.translate(anchor.x - spark.dx * step * 2, anchor.y - 15 - spark.dy * step * 2);
      ctx.rotate(-spark.spin * step);
      ctx.fillStyle = spark.color;
      ctx.fillRect(-spark.size / 2, -spark.size / 2, spark.size, spark.size);
      ctx.restore();
    }
    const list = emblems.get(id);
    if (!list) return;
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
    const now = Date.now();
    const thrust = slams.get(id);
    if (thrust) {
      // animate_shield_slam: 28px out in 75ms, then it fades there
      const age = now - thrust.start;
      const sprite = weaponSprite(thrust.item.name, thrust.item.level, false);
      if (age >= SLAM_MS) slams.delete(id);
      else if (sprite) {
        const reach = 8 + 20 * Math.min(1, age / 75);
        ctx.save();
        ctx.globalAlpha = age <= 75 ? 1 : (SLAM_MS - age) / 75;
        ctx.translate(anchor.x + Math.cos(thrust.angle) * reach, anchor.y - 15 + Math.sin(thrust.angle) * reach);
        ctx.rotate(thrust.angle - Math.PI / 2);
        // rendered at 2x with even padding
        const size = sprite.width / 2;
        ctx.drawImage(sprite, -size / 2, -10 - size / 2, size, size);
        ctx.restore();
      }
    }
    const list = anims.get(id);
    if (!list?.length) return;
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
    sparks = sparks.filter((spark) => now - spark.start < SPARK_MS);
    effects = effects.filter((effect) => {
      if (now < effect.start) return true;
      const art = animFrame(effect.name);
      if (!art) return true;
      const age = now - effect.start;
      const moved = effect.path?.(age);
      const frame = moved?.frame ?? Math.floor(age / 36);
      if ((effect.path && !moved) || frame >= art.def.frames) return false;
      // the client starts the purple puff at 16px
      const isPuff = effect.path && effect.name === 'explode_p';
      const w = (isPuff ? 16 : art.width) + (moved?.grow ?? 0);
      const h = (isPuff ? 16 : art.height) + (moved?.grow ?? 0);
      ctx.globalAlpha = 0.9;
      ctx.drawImage(
        art.image,
        frame * art.width,
        0,
        art.width,
        art.height,
        Math.round(effect.x - w / 2),
        Math.round(effect.y + (moved?.dy ?? 0) - h),
        w,
        h,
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
    beams = beams.filter((item) => drawBeam(ctx, item, now));
  };

  const clear = () => {
    anims.clear();
    emblems.clear();
    poses.clear();
    fades.clear();
    shifts.clear();
    travels.clear();
    slams.clear();
    shieldHits.clear();
    effects = [];
    lines = [];
    beams = [];
    sparks = [];
    ghosts = [];
  };

  return {
    shake,
    isShaking,
    travel,
    isTravelling,
    shiftOf,
    ghost,
    liveGhosts,
    slam,
    shieldHit,
    celebrate,
    face,
    filterOf,
    smoke,
    coin,
    confetti,
    channelSwing,
    startAnim,
    stopAnim,
    hasAnim,
    startEmblem,
    startFade,
    stopFade,
    look,
    mapEffect,
    line,
    beam,
    attack,
    pose,
    drawUnder,
    drawOver,
    drawMap,
    clear,
  };
};

export type TFxEngine = ReturnType<typeof createFx>;
