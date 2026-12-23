import { ACTIVE_COLOR, isBoss } from '@/const/live';
import { resolveClassColor } from '@/lib/ecu/lib/colors';
import {
  directionOf,
  drawCharacter,
  drawSprite,
  drawStand,
  spriteHeight,
  spriteWidth,
} from '@/utils/sprites';

import type { TAnchor } from './ecuCombatText';
import type { TEmoteEngine } from './emotes';
import type { TFxEngine } from './fx';

const WALK_FRAMES = [0, 1, 2, 1];

/** Standing frame, or the walk cycle at the client's pace: faster walkers step faster */
const frameOf = (entity: API.TEntity, isFlying: boolean) => {
  const def = entity.mtype ? G.monsters[entity.mtype] : undefined;
  // `aa` monsters (bats, goos) never stop moving
  if (!def?.aa && (entity.s?.stunned || !(entity.moving || isFlying))) return 1;
  const isWabbit = entity.mtype === 'wabbit';
  const frames = isWabbit ? [0, 1, 2] : WALK_FRAMES;
  const base = isFlying ? 180 : isWabbit ? 220 : 350;
  const interval = Math.max(60, base - (entity.speed ?? def?.speed ?? 60) / 2);
  return frames[Math.floor(Date.now() / interval) % frames.length];
};

/** An emote npc's looping frame: one every 10 ticks, flow sheets ping-pong */
const emoteFrame = (atype?: string) => {
  const tick = Math.floor(Date.now() / 165);
  return atype === 'flow' ? WALK_FRAMES[tick % 4] : tick % 3;
};

/** The body alone, standing at (x, y): npc, monster, character or a dead one's gravestone */
const drawBody = (
  ctx: CanvasRenderingContext2D,
  entity: API.TEntity,
  frame: number,
  direction: number,
  x: number,
  y: number,
  swing?: number,
  headSway?: number,
) => {
  const npc = entity.npc ? G.npcs[entity.npc] : undefined;
  if (entity.mtype) {
    const def = G.monsters[entity.mtype];
    // big and small variants (crab, crabxx, goos) scale the same sheet
    drawSprite(ctx, def?.skin || entity.mtype, frame, direction, x, y, 0, def?.size || 1);
  } else if (entity.rip) {
    drawSprite(ctx, entity.cx?.gravestone || 'gravestone', 0, 0, x, y);
    return;
  } else if (npc?.type === 'static') drawSprite(ctx, entity.skin, 0, 0, x, y);
  else if (npc && npc.type !== 'fullstatic') drawSprite(ctx, entity.skin, emoteFrame(npc.atype), 0, x, y);
  else drawCharacter(ctx, { ...entity, headSway }, frame, direction, x, y, swing);
  if (npc?.stand) drawStand(ctx, npc.stand, x, y + 7);
  else if (entity.stand) drawStand(ctx, `${entity.stand}_texture`, x, y + 3);
};

// filtered bodies are drawn here first, so the filter runs once and not on every cosmetic
const FILTER_SCALE = 2;
// wings, hats and weapons reach this far past the body
const REACH = 30;
const filterCanvas = document.createElement('canvas');
// a filter costs more than the body under it, so its result is kept while the pose holds, but
// not for long: hats animate and sheets load
const FILTER_KEEP_MS = 100;
const filtered = new Map<string, { key: string; at: number; canvas: HTMLCanvasElement }>();

const drawFiltered = (
  ctx: CanvasRenderingContext2D,
  id: string,
  /** all that changes how the body looks */
  poseKey: string,
  filter: string,
  size: { w: number; h: number },
  x: number,
  y: number,
  draw: (target: CanvasRenderingContext2D, x: number, y: number) => void,
) => {
  const width = size.w + REACH * 2;
  const height = size.h + REACH * 2;
  const left = Math.round(width / 2);
  const top = height - REACH;
  const key = `${filter}|${width}|${height}|${poseKey}`;
  const now = performance.now();
  const kept = filtered.get(id);
  if (kept?.key === key && now - kept.at < FILTER_KEEP_MS) {
    ctx.drawImage(kept.canvas, x - left, y - top, width, height);
    return;
  }
  for (const [other, { at }] of filtered) if (now - at > 1000) filtered.delete(other);
  filterCanvas.width = width * FILTER_SCALE;
  filterCanvas.height = height * FILTER_SCALE;
  const target = filterCanvas.getContext('2d')!;
  target.imageSmoothingEnabled = false;
  target.scale(FILTER_SCALE, FILTER_SCALE);
  draw(target, left, top);
  const canvas = kept?.canvas ?? document.createElement('canvas');
  canvas.width = filterCanvas.width;
  canvas.height = filterCanvas.height;
  const result = canvas.getContext('2d')!;
  result.filter = filter;
  result.drawImage(filterCanvas, 0, 0);
  filtered.set(id, { key, at: now, canvas });
  ctx.drawImage(canvas, x - left, y - top, width, height);
};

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

const NAME_FONT = '8px "Inpin Hongmengti", Helvetica, sans-serif';

const drawName = (
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  ink: string,
) => {
  ctx.font = NAME_FONT;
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

/** An npc's name tag, `$` first; a few npcs have no name */
const drawNpcName = (
  ctx: CanvasRenderingContext2D,
  npc: string,
  x: number,
  y: number,
  palette: TPalette,
) => {
  const name = G.npcs[npc]?.name;
  if (name) drawName(ctx, `$ ${name}`, x, y, palette.accent, palette.ink);
};

/**
 * The map's NPCs from G, as the client's add_npc places them: `static` sheets show one frame,
 * `fullstatic` stand in their facing, the rest loop their 3-frame emote. Those in sight come
 * live with the entities; this fills in the ones out of it. Citizens walk about, so only live.
 */
export const drawNpcs = (
  ctx: CanvasRenderingContext2D,
  map: string,
  live: Set<string>,
  palette: TPalette,
) => {
  for (const placed of G.maps[map]?.npcs ?? []) {
    const npc = G.npcs[placed.id];
    const position = placed.position ?? placed.positions?.[0];
    if (!npc?.skin || !position || npc.role === 'citizen' || live.has(placed.id)) continue;
    const [x, y, facing] = position;
    if (npc.type === 'static') drawSprite(ctx, npc.skin, 0, 0, x, y);
    else if (npc.type === 'fullstatic') drawSprite(ctx, npc.skin, 1, facing ?? 0, x, y);
    else drawSprite(ctx, npc.skin, emoteFrame(npc.atype), 0, x, y);
    drawNpcName(ctx, placed.id, x, y - (spriteHeight(npc.skin) || 32) - 2, palette);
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
  emotes: TEmoteEngine,
) => {
  const anchors = new Map<string, TAnchor>();
  for (const { entity, x, y, frame, direction, alpha, isGray } of fx.liveGhosts()) {
    ctx.globalAlpha = alpha;
    const size = { w: spriteWidth(entity.skin) || 26, h: spriteHeight(entity.skin) || 32 };
    const body = (target: CanvasRenderingContext2D, bx: number, by: number) =>
      drawBody(target, entity, frame, direction, bx, by);
    if (isGray) drawFiltered(ctx, `ghost ${entity.id}`, `${frame}|${direction}`, 'grayscale(1)', size, x, y, body);
    else body(ctx, x, y);
  }
  [...entities]
    .sort((a, b) => a.y - b.y)
    .forEach((entity) => {
      const pose = fx.pose(entity.id, entity.moving);
      const frame = frameOf(entity, fx.isTravelling(entity.id));
      const shift = fx.shiftOf(entity.id);
      const emote = emotes.pose(entity.id, entity.moving);
      // an attack overwrites `angle`, so a walker faces where it is really going
      const walking = entity.moving ? entity.heading : undefined;
      const direction =
        pose?.direction ??
        (walking === undefined ? (entity.direction ?? directionOf(entity.angle)) : directionOf(walking));
      const x = entity.x + (pose?.dx ?? 0) + (emote?.dx ?? 0) + shift.x;
      const y = entity.y + (pose?.dy ?? 0) + (emote?.dy ?? 0) + shift.y;
      const look = fx.look(entity.id, entity.s);
      const def = entity.mtype ? G.monsters[entity.mtype] : undefined;
      const skin = entity.mtype ? def?.skin || entity.mtype : entity.skin;
      const scale = def?.size || 1;
      const h = Math.round((spriteHeight(skin) || (entity.mtype ? 20 : 32)) * scale);
      const w = Math.round((spriteWidth(skin) || (entity.mtype ? 20 : 26)) * scale);
      const anchor: TAnchor = {
        x,
        y,
        top: y - h - (entity.mtype ? 6 : 10),
        w,
        h,
        isCharacter: !entity.mtype && !entity.npc,
      };
      fx.drawUnder(ctx, entity.id, anchor);
      ctx.save();
      ctx.globalAlpha = look.alpha;
      // magiport shrinks and blink stretches the sprite about its feet
      if (look.grow) {
        ctx.translate(x, y);
        ctx.scale(look.shrinkWidth ? (w + look.grow) / w : 1, (h + look.grow) / h);
        ctx.translate(-x, -y);
      }
      if (emote?.rotation) {
        ctx.translate(x, y);
        ctx.rotate(emote.rotation);
        ctx.translate(-x, -y);
      }
      const body = (target: CanvasRenderingContext2D, bx: number, by: number) =>
        drawBody(target, entity, frame, direction, bx, by, pose?.swing, emote?.headSway);
      const filter = fx.filterOf(entity);
      const poseKey = [skin, frame, direction, pose?.swing, emote?.headSway, entity.rip].join();
      if (filter) drawFiltered(ctx, entity.id, poseKey, filter, anchor, x, y, body);
      else body(ctx, x, y);
      // bosses have BossBars
      if (entity.mtype && !isBoss(entity.mtype) && (entity.hp < entity.max_hp || entity.target))
        drawBar(ctx, palette, x, y - h - 6, entity.hp / entity.max_hp);
      ctx.restore();
      anchors.set(entity.id, anchor);
      fx.drawOver(ctx, entity.id, anchor);
    });
  ctx.globalAlpha = 1;
  return anchors;
};

/** Player and npc names, drawn after the combat text so it passes behind them; own ones are BossBars' tags */
export const drawNames = (
  ctx: CanvasRenderingContext2D,
  entities: API.TEntity[],
  anchors: Map<string, TAnchor>,
  ownNames: Set<string>,
  palette: TPalette,
) => {
  entities
    .filter((entity) => !ownNames.has(entity.id))
    .sort((a, b) => a.y - b.y)
    .forEach((entity) => {
      const anchor = anchors.get(entity.id);
      if (anchor && entity.npc) drawNpcName(ctx, entity.npc, anchor.x, anchor.top + 8, palette);
      if (!anchor?.isCharacter) return;
      const color = resolveClassColor(entity.ctype);
      const name = entity.name ?? entity.id;
      drawName(ctx, name, anchor.x, anchor.top + 8, color, palette.ink);
      if (entity.afk !== false) return;
      ctx.beginPath();
      // drawName leaves its font set, so this measures the name as drawn
      ctx.arc(anchor.x - ctx.measureText(name).width / 2 - 4, anchor.top + 5, 2, 0, 2 * Math.PI);
      ctx.lineWidth = 2;
      ctx.strokeStyle = palette.ink;
      ctx.stroke();
      ctx.fillStyle = ACTIVE_COLOR;
      ctx.fill();
    });
};
