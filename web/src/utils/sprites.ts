import { AL_ORIGIN, DIRECTION } from '@/const/live';
import { glowPixels, TGlow } from '@/utils/glow';
import { TWeaponPose, weaponPose } from '@/lib/ecu/themes/cow-retro/helpers/weaponPose';

const images = new Map<string, HTMLImageElement>();

/** Starts loading on first ask; draw only once isReady */
export const getImage = (file: string) => {
  let image = images.get(file);
  if (!image) {
    image = new Image();
    image.src = AL_ORIGIN + file;
    images.set(file, image);
  }
  return image;
};

export const isReady = (image: HTMLImageElement) => image.complete && image.naturalWidth > 0;

export const loadImage = (file: string) =>
  new Promise<HTMLImageElement>((resolve) => {
    const image = getImage(file);
    if (image.complete) return resolve(image);
    image.addEventListener('load', () => resolve(image), { once: true });
    // a missing tileset leaves a hole instead of a blank map
    image.addEventListener('error', () => resolve(image), { once: true });
  });

type TSpriteCell = { sheet: any; type: string; size: string; row: number; column: number };

let spriteCells: Map<string, TSpriteCell> | null = null;

const getSpriteCell = (name: string) => {
  if (!spriteCells) {
    spriteCells = new Map();
    for (const def of Object.values<any>(G.sprites)) {
      if (def.skip) continue;
      def.matrix.forEach((row: (string | null)[], i: number) =>
        row.forEach((cell, j) => {
          if (cell)
            spriteCells!.set(cell, {
              sheet: def,
              type: def.type ?? 'full',
              size: def.size ?? 'normal',
              row: i,
              column: j,
            });
        }),
      );
    }
  }
  return spriteCells.get(name);
};

export const spriteType = (name: string) => getSpriteCell(name)?.type;

export const spriteSize = (name: string) => getSpriteCell(name)?.size ?? 'normal';

const LAYER_TYPES = ['v_animation', 'head', 'hair', 'hat', 's_wings', 'face', 'makeup', 'beard'];

/** Frames per row and rows per cell, the same split the client's XYWH table makes */
const cellGrid = ({ sheet: def, type }: TSpriteCell) => {
  let columns = 3;
  let rows = 4;
  if (type === 'animation') rows = 1;
  if (type === 'tail') columns = 4;
  if (LAYER_TYPES.includes(type)) columns = 1;
  if (['a_makeup', 'a_hat'].includes(type)) columns = def.frames || 3;
  if (type === 'head' && def.frames) columns = def.frames;
  if (['emblem', 'gravestone'].includes(type)) (rows = 1), (columns = 1);
  return { columns, rows, def };
};

const grids = new Map<string, ReturnType<typeof cellGrid>>();

/** @returns where a sprite's frames sit in its loaded sheet, undefined while loading */
const frameBox = (name: string) => {
  const cell = getSpriteCell(name);
  if (!cell) return undefined;
  const image = getImage(cell.sheet.file);
  if (!isReady(image)) return undefined;
  if (!grids.has(name)) grids.set(name, cellGrid(cell));
  const { columns, rows, def } = grids.get(name)!;
  const width = image.naturalWidth / (def.columns * columns);
  const height = image.naturalHeight / (def.rows * rows);
  return { cell, image, columns, rows, width, height };
};

// sheets the client cuts to G.dimensions (or trims 2px off the top), generate_textures
const BODY_TYPES = ['full', 'wings', 'body', 'armor', 'skin', 'tail', 'character'];

/**
 * Where one frame sits in its sheet, cut the way the client's generate_textures cuts it.
 * @returns undefined while the sheet loads
 */
const frameRect = (name: string, frame: number, direction: number) => {
  const box = frameBox(name);
  if (!box) return undefined;
  const { cell, image, columns, rows, width, height } = box;
  let sx = (cell.column * columns + (frame % columns)) * width;
  let sy = (cell.row * rows + (direction % rows)) * height;
  let w = width;
  let h = height;
  if (BODY_TYPES.includes(cell.type)) {
    const dims = G.dimensions[name];
    if (dims) {
      // bottom-aligned crop, shifted by the sheet's own x offset
      sx += Math.round((width - dims[0]) / 2 + (dims[2] || 0));
      sy += Math.round(height - dims[1]);
      (w = dims[0]), (h = dims[1]);
    } else (sy += 2), (h -= 2);
  }
  return { image, sx, sy, w, h };
};

/** @returns the drawn height of a sprite's frame, 0 while its sheet is loading */
export const spriteHeight = (name: string) => frameRect(name, 1, 0)?.h ?? 0;

/**
 * Draws one frame of a sprite with its bottom centre at (x, y), like the client's 0.5,1 anchor.
 * @returns the frame's drawn size, 0 while the sheet is still loading
 */
export const drawSprite = (
  ctx: CanvasRenderingContext2D,
  name: string,
  frame: number,
  direction: DIRECTION,
  x: number,
  y: number,
  /** px cut off the frame's bottom, the client's `upper` armor drops the legs */
  cropBottom = 0,
  scale = 1,
) => {
  const rect = frameRect(name, frame, direction);
  if (!rect) return 0;
  const { image, sx, sy, w, h } = rect;
  const dw = w * scale;
  const dh = (h - cropBottom) * scale;
  ctx.drawImage(image, sx, sy, w, h - cropBottom, Math.round(x - dw / 2), Math.round(y - dh), dw, dh);
  return h * scale;
};

/** @returns the frame's width too, for centering what goes on top of it */
export const spriteWidth = (name: string) => frameRect(name, 1, 0)?.w ?? 0;

export const directionOf = (angle = 90) => {
  if (Math.abs(angle) < 70) return DIRECTION.right;
  if (Math.abs(Math.abs(angle) - 180) < 70) return DIRECTION.left;
  if (Math.abs(angle + 90) < 90) return DIRECTION.up;
  return DIRECTION.down;
};

const HEAD_DY: Record<string, number> = {
  large: 2,
  tall: 1,
  normal: 0,
  small: -1,
  xsmall: -3,
  xxsmall: -4,
};

/** the client's SSU: size, plus "slender" for slender sheets, so an upper only fits its own build */
const sizeUnit = (name: string) =>
  spriteSize(name) + (G.cosmetics.prop[name]?.includes('slender') ? 'slender' : '');

const WEAPON_TYPES = ['weapon', 'tool'];

/** the item's hand texture: `skin_r` at rest, `skin_c`/`skin` mid-swing */
const weaponIcon = (name: string, swinging: boolean) => {
  const def = G.items[name];
  let skin = (!swinging && def.skin_r) || def.skin_c || def.skin;
  if (!G.positions[skin]) skin = 'placeholder';
  const [setName, column, row] = G.positions[skin];
  return { image: getImage(G.imagesets[setName || 'pack_20'].file), sx: column * 20, sy: row * 20 };
};

// the client's map runs at 2x, and its weapon filters are sized in screen px
const FILTER_RES = 2;

/**
 * The client's calculate_item_grade as item_upgrade_glow calls it, without the item: a base
 * grade from the first `grades` threshold at level 0 (rare bases like the Fiery Blade start at 1).
 */
const baseGrade = (def: any) => {
  if (!(def.upgrade || def.compound)) return 0;
  // thresholds ascend, so the grade is how many a level 0 item already meets
  return (def.grades || [9, 10, 11, 12]).filter((at: number) => at <= 0).length;
};

/** game.js item_upgrade_glow: glows once level + base grade reaches 10, stronger to +13 */
export const glowOf = (item?: { name: string; level?: number } | null): TGlow | undefined => {
  const def = item && G.items[item.name];
  if (!def) return undefined;
  const level = item.level ?? 0;
  const grade = Math.min(baseGrade(def), 4);
  if (level + grade < 10) return undefined;
  const lvl = Math.min(level, 13);
  return {
    distance: 8 + (lvl + [1, 1.5, 2, 2, 2][grade] - 10) * 3,
    strength: 4 + (lvl + [1.5, 1.75, 2, 2, 2][grade] - 10) * 2,
    color: def.cx?.accent || '#DBDBBF',
  };
};

/** A canvas with the glow around what is on it. Pad it by `distance` first. */
export const applyGlow = (src: HTMLCanvasElement, glow: TGlow) => {
  const { width, height } = src;
  let data: ImageData;
  try {
    data = src.getContext('2d')!.getImageData(0, 0, width, height);
  } catch {
    // a sheet from another origin taints the canvas: no glow rather than a dead frame loop
    return src;
  }
  const result = document.createElement('canvas');
  result.width = width;
  result.height = height;
  const pixels = glowPixels(data.data, width, height, glow);
  result.getContext('2d')!.putImageData(new ImageData(pixels, width, height), 0, 0);
  return result;
};

/** px of an item's icon in a weaponSprite, without its padding */
const heldSize = (scale: number) => Math.round(20 * FILTER_RES * scale);

/** Draws a weaponSprite with the bottom centre of its icon at the canvas's origin */
const drawHeld = (ctx: CanvasRenderingContext2D, sprite: HTMLCanvasElement, scale: number) => {
  const size = sprite.width / FILTER_RES;
  const pad = (sprite.width - heldSize(scale)) / 2 / FILTER_RES;
  ctx.drawImage(sprite, -size / 2, pad - size, size, size);
};

const weaponCache = new Map<string, HTMLCanvasElement>();

/**
 * The weapon as the client shows it in hand: its upgrade glow, or else the 2px dark outline
 * (OutlineFilter). Rendered once at the client's 2x and cached. The filters are as wide around a
 * weapon drawn smaller, so `scale` belongs in here and not in the canvas it is drawn on.
 * @returns undefined while its imageset loads
 */
export const weaponSprite = (
  name: string,
  level: number | undefined,
  swinging: boolean,
  scale = 1,
) => {
  const key = `${name}:${level ?? 0}:${swinging}:${scale}`;
  const cached = weaponCache.get(key);
  if (cached) return cached;
  const icon = weaponIcon(name, swinging);
  if (!isReady(icon.image)) return undefined;
  const glow = glowOf({ name, level });
  const pad = glow ? Math.ceil(glow.distance) + 4 : 4;
  const iconSize = heldSize(scale);
  const size = iconSize + pad * 2;
  const paint = (color?: string) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const c = canvas.getContext('2d')!;
    c.imageSmoothingEnabled = false;
    c.drawImage(icon.image, icon.sx, icon.sy, 20, 20, pad, pad, iconSize, iconSize);
    if (color) (c.globalCompositeOperation = 'source-in'), (c.fillStyle = color), c.fillRect(0, 0, size, size);
    return canvas;
  };
  let out = paint();
  if (glow) out = applyGlow(out, glow);
  else {
    const ctx = out.getContext('2d')!;
    ctx.globalCompositeOperation = 'destination-over';
    const shape = paint('#444444');
    for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-2, -2], [2, -2], [-2, 2], [2, 2]])
      ctx.drawImage(shape, dx, dy);
  }
  weaponCache.set(key, out);
  return out;
};

export type TLook = {
  skin: string;
  cx?: Record<string, string>;
  slots?: Record<string, { name: string; level?: number } | null | undefined>;
  moving?: boolean;
  /** px the head is off to the side, mid head wiggle */
  headSway?: number;
  /** weapons held to be seen, by cow-retro's poses, instead of as on the map */
  isPosed?: boolean;
};

type TLayer = { zy: number; draw: () => void };

/**
 * A weapon in hand, game.js cosmetics_logic's "wea" branch.
 * @param swing frames since the attack started (the client's fx.attack[1]), undefined at rest
 */
const weaponLayer = (
  ctx: CanvasRenderingContext2D,
  name: string,
  level: number | undefined,
  main: boolean,
  i: number,
  j: number,
  swing: number | undefined,
  x: number,
  y: number,
  xDisp: number,
): TLayer => {
  const def = G.items[name];
  const wcx = def.cx || {};
  const staff = ['wblade', 'staff'].includes(def.wtype);
  const rod = def.wtype === 'rod';
  const pickaxe = def.wtype === 'pickaxe';
  const crossbow = def.wtype === 'crossbow';
  const blade = !staff && !rod && !pickaxe && def.wtype !== 'bow' && !crossbow;
  const extension = !!wcx.extension;
  const scale = wcx.scale || 1;
  const mainh = main ? 1 : -1;
  let xx = [-0.5, 0, 0.5][i] ?? 0;
  let yy = xx;
  let mirror = false;
  let rotation = 0;
  let zy = -(1000 + mainh);
  if (j === 0) {
    if (mainh === -1) mirror = true;
    if (extension) {
      xx += mainh * -3;
      yy += 1;
      rotation = mainh * 0.5 * Math.PI;
      if (wcx.small) xx += mainh * -5;
    }
    yy -= 2;
    if (wcx.small) yy -= 5;
  } else if (j === 1 || j === 2) {
    // left (1) and right (2) mirror each other
    const side = j === 1 ? 1 : -1;
    mirror = j === 1;
    xx *= side * mainh;
    yy *= side * mainh;
    if (extension) yy += Math.round(1 / scale);
    else yy -= 2;
    if (blade || crossbow) {
      if (extension) rotation = side * 0.5 * Math.PI;
      else xx += side * 2;
    } else {
      rotation = -side * 0.25 * Math.PI;
      xx += side * 8;
      yy -= 3;
    }
    if (wcx.large) xx += side * 2;
    if (wcx.small) yy -= 5;
  } else {
    zy = 1000 + mainh;
    if (mainh === 1) mirror = true;
    yy = 0;
    if (extension) {
      xx += mainh * -3;
      yy += 1;
      rotation = mainh * 0.5 * Math.PI;
      if (wcx.small) xx += mainh * -5;
    }
    if (wcx.small) yy -= 5;
  }
  let swinging = false;
  if (swing !== undefined) {
    zy *= -1;
    let divider = 40;
    if (blade) divider = 20;
    else {
      let distx = 8;
      if (staff) (distx = 16), (yy += 3);
      if ((rod || pickaxe || crossbow) && j !== 1 && j !== 2) (yy += -8), (mirror = true);
      yy += 5;
      if (j === 1 || j === 2) xx += (xx > 0 ? -1 : 1) * distx;
      if (j === 1) (rotation = 0), (mirror = false);
      if (j === 2) (rotation = 0), (mirror = true);
    }
    if (rotation > 0 || j === 2) rotation += (swing * Math.PI) / divider;
    else rotation -= (swing * Math.PI) / divider;
    swinging = swing > 2 && swing <= 8;
    if (swing < 5) {
      xx += (xx > 0 ? -1 : 1) * [1, 2, 3, 4, 6][swing];
      yy -= [0.5, 1, 1.25, 1.5, 2][swing];
    } else if (swing < 10) {
      xx += (xx > 0 ? -1 : 1) * [5, 4, 3, 2, 1][swing - 5];
      yy -= [2, 1.5, 1.25, 1, 0.5][swing - 5];
    }
  }
  if (scale <= 0.5) yy -= 6;
  else if (scale <= 0.75) yy -= 3;
  return {
    zy,
    draw: () => {
      const sprite = weaponSprite(name, level, swinging, scale);
      if (!sprite) return;
      ctx.save();
      ctx.translate(x + xx + xDisp, y - 4 + yy);
      ctx.rotate(rotation);
      ctx.scale(mirror ? -1 : 1, 1);
      drawHeld(ctx, sprite, scale);
      ctx.restore();
    },
  };
};

/** cow-retro's poses for what is in both hands; the main hand decides which way the body faces */
export const weaponPoses = (slots: TLook['slots']) => {
  const defOf = (slot: string) => G.items[slots?.[slot]?.name ?? ''];
  const isDual = defOf('offhand')?.type === 'weapon';
  const poseOf = (slot: string, isMainhand: boolean) => {
    const def = defOf(slot);
    const isBurning = !!def?.skin_r;
    return weaponPose({
      name: slots?.[slot]?.name,
      wtype: def?.wtype,
      isBurning,
      isMainhand,
      isDual,
    });
  };
  return { mainhand: poseOf('mainhand', true), offhand: poseOf('offhand', false) };
};

/** shortcut: held still, cow-retro's magic blade also swings and its broom bobs */
const posedLayer = (
  ctx: CanvasRenderingContext2D,
  name: string,
  level: number | undefined,
  main: boolean,
  pose: TWeaponPose,
  x: number,
  y: number,
): TLayer => {
  const scale = G.items[name].cx?.scale || 1;
  const side = main ? 1 : -1;
  const draw = () => {
    const sprite = weaponSprite(name, level, true, scale);
    if (!sprite) return;
    ctx.save();
    ctx.translate(x + side * pose.x, y - pose.y);
    ctx.scale(side, 1);
    ctx.rotate((pose.turn * Math.PI) / 180);
    ctx.scale(pose.isMirrored ? -1 : 1, 1);
    drawHeld(ctx, sprite, scale);
    ctx.restore();
  };
  return { zy: (pose.isBehind ? -1 : 1) * (1000 + side), draw };
};

/**
 * Body and every cosmetic in the client's stacking order: game.js cosmetics_logic.
 * shortcut: no gravestone for the dead, add it if it matters
 * @param swing frames into a weapon swing, undefined at rest
 * @returns the body frame's height
 */
export const drawCharacter = (
  ctx: CanvasRenderingContext2D,
  look: TLook,
  i: number,
  j: DIRECTION,
  x: number,
  y: number,
  swing?: number,
) => {
  const { skin, slots } = look;
  const cx = { ...(look.cx ?? {}) };
  const height = spriteHeight(skin);
  if (!height) return 0;
  const T = spriteType;
  const bodyType = ['armor', 'body', 'character'].includes(T(skin) ?? '') ? T(skin)! : 'full';
  const props = new Set<string>();
  for (const cid of [skin, ...Object.values(cx)])
    (G.cosmetics.prop[cid] ?? []).forEach((prop: string) => props.add(prop));
  if (bodyType !== 'full' && !cx.head) cx.head = 'makeup117';

  const cosmetics = G.cosmetics;
  const now = Date.now();
  // old 26px sheets are not centred
  const xDisp = spriteWidth(skin) % 2 ? 0 : -0.5;
  const sway = look.headSway ?? 0;
  // a skin with its head drawn on sways whole
  if (!cx.head) x += sway * 0.7;
  const headX = cx.head ? xDisp + sway : xDisp;
  const headDy = HEAD_DY[spriteSize(skin)] ?? 0;
  const headY = cosmetics.head_y?.[skin] || 0;
  const headDh = cosmetics.head[cx.head]?.[3] || 0;
  const hairDy = (cosmetics.hair[cx.hair]?.[0] || 0) + headDh;
  const hairDh = cosmetics.hair[cx.hair]?.[1] || 0;
  const hatDy = (cosmetics.hat[cx.hat] || 0) + headDh;
  const bob = i === 1 ? 0 : 1;

  const layers: TLayer[] = [{ zy: 0, draw: () => drawSprite(ctx, skin, i, j, x, y) }];
  /** a head-anchored layer: `place` px above the feet, bobbing with the walk */
  const headLayer = (cid: string, zy: number, place: number, frame = 0) =>
    layers.push({
      zy,
      draw: () => drawSprite(ctx, cid, frame, j, x + headX, y - place + headY + bob),
    });

  const add = (cid: string) => {
    const type = T(cid);
    if (type === 'head') {
      const covers = cosmetics.prop[skin]?.includes('covers');
      const interval = cosmetics.head_animation?.[cid];
      headLayer(
        cid,
        j === 3 ? -1 : j < 3 && covers ? -2 : 1,
        cosmetics.default_head_place + headDy,
        interval ? Math.floor(now / interval) : 0,
      );
    } else if (type === 'hair') headLayer(cid, 2, cosmetics.default_hair_place + headDy + hairDy);
    else if (type === 'hat' || type === 'a_hat') {
      const interval = cosmetics.hat_animation?.[cid];
      const frame = type === 'a_hat' && interval ? Math.floor(now / interval) : i;
      headLayer(cid, 3, cosmetics.default_hat_place + headDy + hairDh + hatDy, frame);
    } else if (type === 'face')
      headLayer(cid, 2.5, cosmetics.default_head_place + headDy + cosmetics.default_face_position);
    else if (type === 'beard' || type === 'makeup' || type === 'a_makeup') {
      const position =
        type === 'beard' ? cosmetics.default_beard_position : cosmetics.default_makeup_position;
      headLayer(
        cid,
        type === 'beard' ? 2.75 : 3.5,
        cosmetics.default_head_place + headDy + position,
        Math.floor(now / 66),
      );
    } else if (type === 'armor')
      // an upper: its legs cut, 8px up
      layers.push({ zy: 2, draw: () => drawSprite(ctx, cid, i, j, x, y - 8, 8) });
    else if (type === 'skin') layers.push({ zy: -1, draw: () => drawSprite(ctx, cid, i, j, x, y) });
    else if (type === 'wings') {
      const dx = [-2.5, 5, -9, -5][j];
      layers.push({
        zy: j === 3 ? 6 : -6,
        draw: () => drawSprite(ctx, cid, i, j, x + dx + xDisp, y),
      });
    } else if (type === 's_wings') {
      const back = cosmetics.back?.[cid] ?? 3;
      const dx = i - 1 + (j === 1 ? back : j === 2 ? -back : 0);
      layers.push({
        zy: j === 3 ? 6 : -6,
        draw: () => drawSprite(ctx, cid, 0, j, x + dx + xDisp, y + bob),
      });
    } else if (type === 'tail') {
      const frame = look.moving ? Math.floor(now / 150) % 4 : 0;
      layers.push({
        zy: j === 3 ? 6 : -6,
        draw: () => drawSprite(ctx, cid, frame, j, x + xDisp, y),
      });
    }
  };

  for (const [place, cid] of Object.entries(cx)) {
    if (!cid || place === 'stone') continue;
    if (place === 'hair' && props.has('no_hair')) continue;
    if (place === 'hat' && props.has('no_hat')) continue;
    if ((bodyType === 'full' || bodyType === 'character') && ['head', 'hair'].includes(place))
      continue;
    if (
      place === 'upper' &&
      (bodyType === 'full' ||
        bodyType === 'character' ||
        T(cid) !== 'armor' ||
        sizeUnit(cid) !== sizeUnit(skin))
    )
      continue;
    if (bodyType === 'armor' && place === 'head') {
      const skinHead = cosmetics.head[cid];
      const size = spriteSize(skin);
      add(
        size === 'small'
          ? skinHead?.[0] || 'sskin1a'
          : size === 'large'
            ? skinHead?.[2] || 'lskin1a'
            : skinHead?.[1] || 'mskin1a',
      );
    }
    add(cid);
  }

  const poses = look.isPosed ? weaponPoses(slots) : undefined;
  for (const [slot, main] of [
    ['mainhand', true],
    ['offhand', false],
  ] as const) {
    const item = slots?.[slot];
    const name = item?.name;
    const def = name && G.items[name];
    if (!def || !G.positions[def.skin_c || def.skin]) continue;
    // the offhand only shows weapons, the mainhand tools too
    if (!(main ? WEAPON_TYPES : ['weapon']).includes(def.type)) continue;
    if (poses) layers.push(posedLayer(ctx, name, item?.level, main, poses[slot], x, y));
    else layers.push(weaponLayer(ctx, name, item?.level, main, i, j, swing, x, y, xDisp));
  }

  // stable sort keeps insertion order among equal layers, like the client's
  layers.sort((a, b) => a.zy - b.zy).forEach((layer) => layer.draw());
  return height;
};

// a skill icon's backdrop is black, give or take
const BACKDROP_MAX = 24;
/** names the coin stack of the client's gold animation; its `gold` icon is a bar */
export const COINS = 'coins';
const skillIcons = new Map<string, HTMLCanvasElement>();

/**
 * A skill or item icon without its black backdrop, if it has one, cropped to the art and edged in
 * `outline`. Only black reaching in from the border goes, so dark parts inside the art stay. Cached.
 * @returns undefined while its imageset loads
 */
export const skillIcon = (skin: string, outline: string) => {
  const cached = skillIcons.get(skin);
  if (cached) return cached;
  const [setName, column, row] =
    skin === COINS ? ['', 0, 0] : (G.positions[skin] ?? G.positions.placeholder);
  const { file, size } =
    skin === COINS ? { file: G.animations.gold.file, size: 20 } : G.imagesets[setName || 'pack_20'];
  const image = getImage(file);
  if (!isReady(image)) return undefined;
  const art = document.createElement('canvas');
  art.width = art.height = size;
  const ctx = art.getContext('2d')!;
  ctx.drawImage(image, column * size, row * size, size, size, 0, 0, size, size);
  const pixels = ctx.getImageData(0, 0, size, size);
  const { data } = pixels;
  const queue: [number, number][] = [];
  // item icons are cut out already, and their dark edges must stay
  const hasBackdrop = data[3] > 0;
  for (let i = 0; hasBackdrop && i < size; i++) queue.push([i, 0], [i, size - 1], [0, i], [size - 1, i]);
  const seen = new Set<number>();
  while (queue.length) {
    const [x, y] = queue.pop()!;
    const at = (y * size + x) * 4;
    if (x < 0 || y < 0 || x >= size || y >= size || seen.has(at)) continue;
    seen.add(at);
    if (data[at + 3] && Math.max(data[at], data[at + 1], data[at + 2]) > BACKDROP_MAX) continue;
    data[at + 3] = 0;
    queue.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  ctx.putImageData(pixels, 0, 0);
  const solid = [...Array(size * size).keys()].filter((i) => data[i * 4 + 3]);
  const xs = solid.map((i) => i % size);
  const ys = solid.map((i) => Math.floor(i / size));
  // an all-black icon keeps its full, empty square
  const left = solid.length ? Math.min(...xs) : 0;
  const top = solid.length ? Math.min(...ys) : 0;
  const out = document.createElement('canvas');
  out.width = (solid.length ? Math.max(...xs) : size - 1) - left + 3;
  out.height = (solid.length ? Math.max(...ys) : size - 1) - top + 3;
  const target = out.getContext('2d')!;
  for (const [dx, dy] of [[0, 1], [2, 1], [1, 0], [1, 2]]) target.drawImage(art, dx - left, dy - top);
  target.globalCompositeOperation = 'source-in';
  target.fillStyle = outline;
  target.fillRect(0, 0, out.width, out.height);
  target.globalCompositeOperation = 'source-over';
  target.drawImage(art, 1 - left, 1 - top);
  skillIcons.set(skin, out);
  return out;
};

const effectIcons = new Map<string, string>();

/** skillIcon as an image URL; undefined while its imageset loads */
export const effectIconUrl = (skin: string) => {
  // the outline of the combat text's icons, as both share skillIcon's cache
  if (!effectIcons.has(skin)) {
    const url = skillIcon(skin, '#16110d')?.toDataURL();
    if (url) effectIcons.set(skin, url);
  }
  return effectIcons.get(skin);
};

/** A merchant's stand, its bottom centre at (x, y); G.positions cuts these from a tileset by px */
export const drawStand = (ctx: CanvasRenderingContext2D, texture: string, x: number, y: number) => {
  const cut = G.positions[texture];
  if (!cut || cut.length < 5) return;
  const [tileset, sx, sy, w, h] = cut;
  const image = getImage(G.tilesets[tileset].file);
  if (isReady(image)) ctx.drawImage(image, sx, sy, w, h, Math.round(x - w / 2), Math.round(y - h), w, h);
};

/** CSS for an icon cut from its imageset at a fixed size, as the client's item_container does */
export const iconStyle = (skin: string, size = 40): React.CSSProperties => {
  const [setName, column, row] = G.positions[skin] ?? G.positions.placeholder;
  const set = G.imagesets[setName || 'pack_20'];
  const scale = size / set.size;
  return {
    width: size,
    height: size,
    backgroundImage: `url(${AL_ORIGIN}${set.file})`,
    backgroundPosition: `-${column * size}px -${row * size}px`,
    backgroundSize: `${set.columns * set.size * scale}px ${set.rows * set.size * scale}px`,
    imageRendering: 'pixelated',
  };
};

export const itemIconStyle = (item: NonNullable<API.TItem>, size = 40) =>
  iconStyle((item as { skin?: string }).skin || G.items[item.name]?.skin || item.name, size);
