import { getImage, isReady } from '@/utils/sprites';

import type { TAnchor } from './ecuCombatText';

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

  const ingest = (actions: API.TAction[], now = Date.now()) => {
    for (const action of actions) {
      const def = G.projectiles[action.projectile ?? ''];
      const anim = def?.animation && G.animations[def.animation];
      if (!anim) continue;
      shots.push({
        pid: action.pid,
        animation: def.animation,
        attacker: action.attacker,
        target: action.target,
        point:
          action.x !== undefined && action.y !== undefined
            ? { x: action.x, y: action.y }
            : undefined,
        speed: anim.speed || def.speed || 10,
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

  const draw = (ctx: CanvasRenderingContext2D, anchors: Map<string, TAnchor>, now = Date.now()) => {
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
      ctx.save();
      ctx.translate(shot.pos.x, shot.pos.y);
      if (anim.directional) ctx.rotate(shot.rotation);
      ctx.scale(scale, scale);
      // anchor 0.5, 1 like the client's map animations
      ctx.drawImage(image, frame * width, 0, width, height, -width / 2, -height, width, height);
      ctx.restore();
      return true;
    });
  };

  const clear = () => {
    shots = [];
  };

  return { ingest, land, draw, clear };
};
