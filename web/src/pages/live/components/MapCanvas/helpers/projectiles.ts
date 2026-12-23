import type { TGlow } from '@/utils/glow';
import { applyGlow, getImage, isReady } from '@/utils/sprites';

import type { TAnchor } from './ecuCombatText';
import { createTail, drawTail, growTail, hasEyeCandy, type TTail } from './projectileTails';

type TRay = {
  animation: string;
  attacker: string;
  target?: string;
  point?: { x: number; y: number };
  born: number;
};

// the client drops a ray's alpha 0.025 every 16.6ms frame
const RAY_FADE_PER_MS = 0.025 / 16.6;

type TShot = {
  pid?: string;
  animation: string;
  attacker: string;
  target?: string;
  /** where a target-less shot lands */
  point?: { x: number; y: number };
  /** set on the first frame the attacker is on screen */
  pos?: { x: number; y: number };
  speed: number;
  /** the attacker's weapon glow, which a non-pure projectile carries (game.js filter_wglow) */
  glow?: TGlow;
  tail?: TTail;
  firstRotation?: number;
  rotation?: number;
  born: number;
  last: number;
};

// a shot whose target never shows up is dropped after this
const MAX_FLIGHT_MS = 3000;

/** where the client aims: the target's mid-body */
const aimOf = (anchor: TAnchor) => ({ x: anchor.x, y: anchor.y - anchor.h / 2 });

/**
 * Projectiles from attacker to target, functions.js map_animation + game.js update_sprite's
 * "map" branch: they leave 15px above the attacker's feet, home on the target's mid-body, point
 * along their path (sheets are drawn pointing up) and vanish when close, past it, or on their hit.
 */
export const createProjectiles = () => {
  let shots: TShot[] = [];
  // glowed frames at the client's 2x, keyed by animation, frame and glow
  const glowCache = new Map<string, { canvas: HTMLCanvasElement; pad: number }>();

  let rays: TRay[] = [];
  // a tail outlives its shot until it has faded
  let tails: TTail[] = [];

  const ingest = (
    actions: API.TAction[],
    glowOfAttacker: (id: string) => TGlow | undefined,
    now = Date.now(),
  ) => {
    for (const action of actions) {
      const def = G.projectiles[action.projectile ?? ''];
      // instant ones (burst, zapper's gburst) have only a ray, game.js continuous_map_animation
      if (def?.ray && G.animations[def.ray])
        rays.push({
          animation: def.ray,
          attacker: action.attacker,
          target: action.target,
          point:
            action.x !== undefined && action.y !== undefined ? { x: action.x, y: action.y } : undefined,
          born: now,
        });
      const anim = def?.animation && G.animations[def.animation];
      if (!anim) continue;
      const glow = def.pure ? undefined : glowOfAttacker(action.attacker);
      const tail = hasEyeCandy() ? createTail(action.projectile!, glow?.color) : undefined;
      if (tail) tails.push(tail);
      shots.push({
        tail,
        pid: action.pid,
        animation: def.animation,
        attacker: action.attacker,
        target: action.target,
        point:
          action.x !== undefined && action.y !== undefined
            ? { x: action.x, y: action.y }
            : undefined,
        speed: anim.speed || def.speed || 10,
        glow,
        born: now,
        last: now,
      });
    }
  };

  /** the server's hit for a shot removes it, like the client's to_delete */
  const land = (hits: API.THit[]) => {
    const pids = new Set(hits.map((hit) => hit.pid).filter(Boolean));
    if (pids.size) shots = shots.filter((shot) => !shot.pid || !pids.has(shot.pid));
  };

  /** a TilingSprite as tall as the gap, centred between both mid-bodies, following them */
  const drawRays = (ctx: CanvasRenderingContext2D, anchors: Map<string, TAnchor>, now: number) => {
    rays = rays.filter((ray) => {
      const alpha = 1 - (now - ray.born) * RAY_FADE_PER_MS;
      if (alpha <= 0) return false;
      const from = anchors.get(ray.attacker);
      const toAnchor = ray.target ? anchors.get(ray.target) : undefined;
      const to = toAnchor ? aimOf(toAnchor) : ray.point;
      if (!from || !to) return true;
      const a = aimOf(from);
      const image = getImage(G.animations[ray.animation].file);
      if (!isReady(image)) return true;
      const length = Math.hypot(to.x - a.x, to.y - a.y);
      const width = image.naturalWidth;
      ctx.save();
      ctx.globalAlpha = alpha * (G.animations[ray.animation].alpha ?? 1);
      ctx.translate((a.x + to.x) / 2, (a.y + to.y) / 2);
      ctx.rotate(Math.atan2(to.y - a.y, to.x - a.x) + Math.PI / 2);
      // tiles from the strip's top-left, like the TilingSprite at anchor 0.5
      for (let y = 0; y < length; y += image.naturalHeight) {
        const h = Math.min(image.naturalHeight, length - y);
        ctx.drawImage(image, 0, 0, width, h, -width / 2, -length / 2 + y, width, h);
      }
      ctx.restore();
      return true;
    });
  };

  const draw = (ctx: CanvasRenderingContext2D, anchors: Map<string, TAnchor>, now = Date.now()) => {
    drawRays(ctx, anchors, now);
    // a flying shot draws its own, right under its sprite
    const flying = new Set(shots.map((shot) => shot.tail));
    tails = tails.filter((tail) => flying.has(tail) || drawTail(ctx, tail, now));
    shots = shots.filter((shot) => {
      if (now - shot.born > MAX_FLIGHT_MS) return false;
      if (!shot.pos) {
        const from = anchors.get(shot.attacker);
        if (!from) return true;
        shot.pos = { x: from.x, y: from.y - 15 };
        // close shots slow down, so they are seen leaving
        const goal = shot.target && anchors.get(shot.target);
        if (goal && Math.hypot(goal.x - from.x, aimOf(goal).y - shot.pos.y) < 100) shot.speed *= 0.75;
      }
      const targetAnchor = shot.target ? anchors.get(shot.target) : undefined;
      const goal = targetAnchor ? aimOf(targetAnchor) : shot.point;
      if (!goal) return false;
      const anim = G.animations[shot.animation];
      let dx = goal.x - shot.pos.x;
      let dy = goal.y - shot.pos.y;
      const rotation = Math.atan2(dy, dx) + Math.PI / 2;
      shot.firstRotation ??= rotation;
      shot.rotation ??= rotation;
      // keeps its heading on the last stretch, so it doesn't spin over the target
      if (Math.hypot(dx, dy) > 50) shot.rotation = rotation;
      const left = Math.hypot(dx, dy) + 0.0001;
      const step = (shot.speed * (now - shot.last)) / 1000;
      shot.last = now;
      shot.pos = { x: shot.pos.x + (dx / left) * step, y: shot.pos.y + (dy / left) * step };
      dx = goal.x - shot.pos.x;
      dy = goal.y - shot.pos.y;
      // past the goal once the heading turns more than 90°, wrapped so a leftward shot doesn't flip
      const turn = shot.firstRotation - (Math.atan2(dy, dx) + Math.PI / 2);
      const passed = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) > Math.PI / 2;
      if (Math.hypot(dx, dy) < 16 || passed) return false;

      const image = getImage(anim.file);
      if (!isReady(image)) return true;
      const frames = anim.frames || 1;
      const width = Math.floor(image.naturalWidth / frames);
      const height = image.naturalHeight;
      // framefps is the ms per frame
      const frame = Math.floor((now - shot.born) / (anim.framefps || 15)) % frames;
      const scale = anim.scale || 1;
      if (shot.tail) {
        // a directional sprite's bottom is its rear, often a few empty rows, so the tail starts a
        // bit under it; the others trail from their middle
        const angle = anim.directional ? shot.rotation : 0;
        const lift = height * scale * (anim.directional ? 0.25 : 0.5);
        growTail(
          shot.tail,
          { x: shot.pos.x + Math.sin(angle) * lift, y: shot.pos.y - Math.cos(angle) * lift },
          now,
        );
        drawTail(ctx, shot.tail, now);
      }
      ctx.save();
      ctx.translate(shot.pos.x, shot.pos.y);
      if (anim.directional) ctx.rotate(shot.rotation);
      ctx.scale(scale, scale);
      // anchor 0.5, 1 like the client's map animations
      if (shot.glow) {
        const { distance, strength, color } = shot.glow;
        const key = `${shot.animation}:${frame}:${distance}:${strength}:${color}`;
        let glowed = glowCache.get(key);
        if (!glowed) {
          const pad = Math.ceil(distance) + 2;
          const canvas = document.createElement('canvas');
          // the glow is as wide around a smaller shot, so the frame is scaled before it
          const [w, h] = [Math.round(width * 2 * scale), Math.round(height * 2 * scale)];
          canvas.width = w + pad * 2;
          canvas.height = h + pad * 2;
          const c = canvas.getContext('2d')!;
          c.imageSmoothingEnabled = false;
          c.drawImage(image, frame * width, 0, width, height, pad, pad, w, h);
          glowed = { canvas: applyGlow(canvas, shot.glow), pad };
          glowCache.set(key, glowed);
        }
        const { canvas, pad } = glowed;
        ctx.scale(1 / scale, 1 / scale);
        ctx.drawImage(canvas, -canvas.width / 4, (pad - canvas.height) / 2, canvas.width / 2, canvas.height / 2);
      } else
        ctx.drawImage(image, frame * width, 0, width, height, -width / 2, -height, width, height);
      ctx.restore();
      return true;
    });
  };

  const clear = () => {
    shots = [];
    rays = [];
    tails = [];
  };

  return { ingest, land, draw, clear };
};
