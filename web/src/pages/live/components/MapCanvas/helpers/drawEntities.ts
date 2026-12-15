import { resolveClassColor } from '@/lib/ecu/lib/colors';
import { directionOf, drawCharacter, drawSprite, spriteHeight, spriteWidth } from '@/utils/sprites';

import type { TAnchor } from './ecuCombatText';
import type { TFxEngine } from './fx';

const WALK_FRAMES = [0, 1, 2, 1];

/** Standing frame, or the walk cycle while moving */
const frameOf = (moving?: boolean) =>
  moving ? WALK_FRAMES[Math.floor(Date.now() / 150) % WALK_FRAMES.length] : 1;

export type TPalette = { ink: string; accent: string; hp: string };

/** The active theme's colors, for drawing outside of CSS */
export const readPalette = (): TPalette => {
  const style = getComputedStyle(document.documentElement);
  const color = (name: string) => `rgb(${style.getPropertyValue(name).trim().replace(/ +/g, ',')})`;
  return { ink: color('--hud-ink'), accent: color('--hud-accent'), hp: color('--hud-hp') };
};

const drawBar = (
  ctx: CanvasRenderingContext2D,
  palette: TPalette,
  x: number,
  y: number,
  ratio: number,
) => {
  ctx.fillStyle = palette.ink;
  ctx.fillRect(x - 13, y, 26, 4);
  ctx.fillStyle = palette.hp;
  ctx.fillRect(x - 12, y + 1, Math.max(0, 24 * ratio), 2);
};

const drawName = (
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  ink: string,
) => {
  ctx.font = '8px "Inpin Hongmengti", Helvetica, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 2;
  // the default miter join spikes out of the font's square corners
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ink;
  ctx.strokeText(text, x, y);
  ctx.lineJoin = 'miter';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
};

/**
 * The map's NPCs from G, as the client's add_npc places them: `static` sheets show one frame,
 * `fullstatic` stand in their facing, the rest loop their 3-frame emote.
 */
export const drawNpcs = (ctx: CanvasRenderingContext2D, map: string) => {
  for (const placed of G.maps[map]?.npcs ?? []) {
    const npc = G.npcs[placed.id];
    const position = placed.position ?? placed.positions?.[0];
    if (!npc?.skin || !position) continue;
    const [x, y, facing] = position;
    if (npc.type === 'static') drawSprite(ctx, npc.skin, 0, 0, x, y);
    else if (npc.type === 'fullstatic') drawSprite(ctx, npc.skin, 1, facing ?? 0, x, y);
    else {
      // emote: a frame every 10 ticks, flow sheets ping-pong
      const tick = Math.floor(Date.now() / 165);
      const frame = npc.atype === 'flow' ? [0, 1, 2, 1][tick % 4] : tick % 3;
      drawSprite(ctx, npc.skin, frame, 0, x, y);
    }
  }
};

/**
 * Draws back to front, so lower entities overlap the ones above them.
 * @returns where each entity stands, its sprite top and drawn size, for combat text and effects
 */
export const drawEntities = (
  ctx: CanvasRenderingContext2D,
  entities: API.TEntity[],
  palette: TPalette,
  fx: TFxEngine,
) => {
  const anchors = new Map<string, TAnchor>();
  [...entities]
    .sort((a, b) => a.y - b.y)
    .forEach((entity) => {
      const pose = fx.pose(entity.id, entity.moving);
      const frame = frameOf(entity.moving);
      const direction = pose?.direction ?? directionOf(entity.angle);
      const x = entity.x + (pose?.dx ?? 0);
      const y = entity.y + (pose?.dy ?? 0);
      const look = fx.look(entity.id, entity.s);
      ctx.globalAlpha = entity.rip ? 0.4 : look.alpha;
      // magiport shrinks and blink stretches the sprite about its feet
      const resize = (h: number, w: number) => {
        if (!look.grow || !h || !w) return;
        ctx.translate(x, y);
        ctx.scale(look.shrinkWidth ? (w + look.grow) / w : 1, (h + look.grow) / h);
        ctx.translate(-x, -y);
      };
      if (entity.mtype) {
        const skin = G.monsters[entity.mtype]?.skin || entity.mtype;
        // big and small variants (crab, crabxx, goos) scale the same sheet
        const scale = G.monsters[entity.mtype]?.size || 1;
        const h = Math.round((spriteHeight(skin) || 20) * scale);
        const anchor: TAnchor = {
          x,
          y,
          top: y - h - 6,
          w: Math.round((spriteWidth(skin) || 20) * scale),
          h,
        };
        fx.drawUnder(ctx, entity.id, anchor);
        ctx.save();
        resize(h, anchor.w);
        drawSprite(ctx, skin, frame, direction, x, y, 0, scale);
        ctx.restore();
        if (entity.hp < entity.max_hp) drawBar(ctx, palette, x, y - h - 6, entity.hp / entity.max_hp);
        anchors.set(entity.id, anchor);
        fx.drawOver(ctx, entity.id, anchor);
        return;
      }
      const h = spriteHeight(entity.skin) || 32;
      const anchor: TAnchor = {
        x,
        y,
        top: y - h - 10,
        w: spriteWidth(entity.skin) || 26,
        h,
        isCharacter: true,
      };
      fx.drawUnder(ctx, entity.id, anchor);
      ctx.save();
      resize(h, anchor.w);
      drawCharacter(ctx, entity, frame, direction, x, y, pose?.swing);
      ctx.restore();
      anchors.set(entity.id, anchor);
      fx.drawOver(ctx, entity.id, anchor);
      ctx.globalAlpha = 1;
      drawName(
        ctx,
        entity.name ?? entity.id,
        x,
        y - h - 2,
        resolveClassColor(entity.ctype),
        palette.ink,
      );
    });
  ctx.globalAlpha = 1;
  return anchors;
};
