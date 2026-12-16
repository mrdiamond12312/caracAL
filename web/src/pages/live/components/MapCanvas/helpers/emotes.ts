import { getImage, isReady, weaponSprite } from '@/utils/sprites';

import type { TAnchor } from './ecuCombatText';
import type { TFxEngine } from './fx';

/**
 * Cosmetic emotes, ported from the client's cosmetic_emote_* (game.js) without their sounds.
 * Each is a body motion, pixel art drawn around the player, or both. An emote on someone else
 * runs on the two of them, as `caster` and `target`.
 */

type TEmote = {
  name: string;
  start: number;
  duration: number;
  variation: number;
  role: 'self' | 'caster' | 'target';
  peer?: string;
  /** where the player stood as it began */
  x: number;
  y: number;
  h: number;
  direction: number;
  beat: number;
  /** walkers are not pushed around, checked once a beat */
  isWalking: boolean;
};
type TEgg = { x: number; y: number; start: number; item: string };
export type TEmotePose = { dx: number; dy: number; rotation: number; headSway: number };

const DURATIONS: Record<string, number> = {
  fart: 900,
  wiggle: 950,
  headwiggle: 1100,
  joy: 1500,
  jump: 360,
  superjump: 680,
  highfive: 1900,
  boop: 1200,
  spotlight: 2800,
  pocketstorm: 3300,
  mirrordance: 2400,
  makeawish: 2800,
  ikissyou: 1200,
  sinisterlaugh: 1500,
};
const TARGETED = ['highfive', 'boop', 'spotlight', 'pocketstorm', 'mirrordance'];
const EGGS = ['egg0', 'egg1', 'egg2', 'egg3', 'egg4', 'egg5', 'egg6', 'egg7', 'egg8', 'goldenegg'];
const EGG_FADE_PER_MS = 0.005 / 16.6;
const MAX_KISSES = 4;
// our map always shows names, so art sitting on the head is raised above them
const NAME_GAP = 10;

const FARTS = [
  { duration: 720, colors: ['#4f793f', '#8eaa58', '#c2cc78'], text: 'PFFT', textColor: '#D7E49A', puffs: 6 },
  { duration: 960, colors: ['#526b4f', '#83a064', '#d1b96f'], text: 'PRRT', textColor: '#E5CE86', puffs: 8 },
  { duration: 1200, colors: ['#5f496d', '#8b6688', '#b4946a'], text: 'TOOT', textColor: '#DAB9D8', puffs: 10 },
];
const PALETTES = [
  ['#da54a6', '#4acae1'],
  ['#efb83d', '#8250aa'],
  ['#63bd65', '#a6d7ee'],
];
const HIGHFIVE_PALETTES = [
  ['#d86838', '#4b73b0'],
  ['#efb83d', '#8250aa'],
  ['#63bd65', '#4acae1'],
];
const RAINBOW = ['#f05a67', '#f3984f', '#f4d35e', '#6bc46d', '#55c7dc', '#668ee8', '#b06bd3'];
// half of the rainbow's arch, mirrored around its top point
const ARCH = [[-16, -2], [-16, -4], [-14, -6], [-12, -8], [-10, -10], [-8, -11], [-6, -12], [-4, -13], [-2, -14]];
const ARCH_POINTS = [...ARCH, [0, -14], ...ARCH.map(([x, y]) => [-x, y]).reverse()];
const GOLD = '#efb83d';
const CREAM = '#fff4c7';
const SKIN = '#eec389';
const SKIN_SHADOW = '#9b684a';
const SKIN_LIGHT = '#ffe0a3';

const FONT: Record<string, string[]> = {
  '!': ['1', '1', '1', '0', '1'],
  '-': ['0', '0', '111', '0', '0'],
  A: ['010', '101', '111', '101', '101'],
  B: ['110', '101', '110', '101', '110'],
  C: ['111', '100', '100', '100', '111'],
  D: ['110', '101', '101', '101', '110'],
  I: ['111', '010', '010', '010', '111'],
  J: ['111', '001', '001', '101', '111'],
  L: ['100', '100', '100', '100', '111'],
  M: ['10001', '11011', '10101', '10101', '10101'],
  O: ['111', '101', '101', '101', '111'],
  S: ['111', '100', '111', '001', '111'],
  T: ['111', '010', '010', '010', '010'],
  Y: ['101', '101', '010', '010', '010'],
};

/** The client's pixel drawing helpers, on a canvas already moved to the player's feet */
const brush = (ctx: CanvasRenderingContext2D) => {
  const rect = (color: string, x: number, y: number, w = 1, h = 1) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  };
  const line = (color: string, fromX: number, fromY: number, toX: number, toY: number, size = 1) => {
    const [x0, y0, x1, y1] = [fromX, fromY, toX, toY].map(Math.round);
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= steps; i++) {
      const t = steps ? i / steps : 0;
      rect(color, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, size, size);
    }
  };
  const star = (x: number, y: number, r: number, first: string, second: string) => {
    rect(first, x - 1, y - 1, 3, 3);
    line(second, x - r, y, x - 3, y);
    line(second, x + 3, y, x + r, y);
    line(second, x, y - r, x, y - 3);
    line(second, x, y + 3, x, y + r);
    for (const dx of [-r + 1, r - 2]) for (const dy of [-r + 1, r - 2]) rect(first, x + dx, y + dy, 2, 2);
  };
  const heart = (x: number, y: number, color: string) => {
    rect(color, x - 3, y, 3, 2);
    rect(color, x + 1, y, 3, 2);
    rect(color, x - 4, y + 2, 8, 2);
    rect(color, x - 3, y + 4, 6, 2);
    rect(color, x - 1, y + 6, 2, 2);
  };
  const palm = (x: number, y: number, side: number, sleeve: string) => {
    line(sleeve, x - side * 7, y + 5, x - side * 3, y + 4, 3);
    rect(SKIN_SHADOW, x - 3, y - 1, 7, 8);
    rect(SKIN, x - 2, y, 5, 6);
    for (const finger of [-2, 0, 2]) {
      const reach = Math.abs(finger) / 2;
      rect(SKIN_SHADOW, x + finger, y - 5 - reach, 2, 5 + reach);
      rect(SKIN, x + finger, y - 4 - reach, 1, 4 + reach);
    }
    rect(SKIN_SHADOW, x + side * 3 - (side < 0 ? 2 : 0), y + 2, 3, 4);
    rect(SKIN, x + side * 3 - (side < 0 ? 1 : 0), y + 2, 1, 3);
    rect(SKIN_LIGHT, x - side, y, 1, 3);
  };
  const pointingHand = (tipX: number, y: number, side: number, sleeve: string) => {
    const x = tipX - side * 5;
    line(sleeve, side * 4, y + 5, x - side * 3, y + 3, 3);
    rect(SKIN_SHADOW, x - 2, y, 5, 6);
    rect(SKIN, x - 1, y + 1, 3, 4);
    line(SKIN_SHADOW, x + side * 2, y + 1, tipX, y + 1, 3);
    line(SKIN, x + side * 2, y, tipX, y);
    rect(SKIN_LIGHT, tipX - (side < 0 ? 2 : 0), y, 2, 2);
    rect(SKIN_SHADOW, x - side * 3 - (side < 0 ? 1 : 0), y + 4, 2, 3);
  };
  const discoArm = (top: number, side: number, isRaised: boolean, color: string) => {
    const x = side * (isRaised ? 15 : 13);
    const y = top + (isRaised ? 2 : 18);
    line('#31263e', side * 4, top + 14, x, y, 3);
    line(color, side * 5, top + 13, x - side, y + (isRaised ? 1 : -1));
    rect(SKIN, x - 1, y - 1, 3, 3);
    rect(SKIN_LIGHT, x + side - (side < 0 ? 2 : 0), y - (isRaised ? 3 : 0), 2, isRaised ? 3 : 1);
  };
  const glyph = (letter: string, x: number, y: number, color: string, scale = 1) =>
    FONT[letter].forEach((row, j) =>
      [...row].forEach((bit, i) => bit === '1' && rect(color, x + i * scale, y + j * scale, scale, scale)),
    );
  /** centered on `x` */
  const word = (text: string, x: number, y: number, color: string) => {
    const width = [...text].reduce((sum, letter) => sum + FONT[letter][0].length + 1, -1);
    let cursor = Math.round(x - width / 2);
    for (const letter of text) {
      glyph(letter, cursor, y, color);
      cursor += FONT[letter][0].length + 1;
    }
  };
  /** small outlined type, for what the client writes in its own font */
  const label = (text: string, y: number, color: string) => {
    ctx.font = '7px "Inpin Hongmengti", Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#17121D';
    ctx.strokeText(text, 0, y);
    ctx.fillStyle = color;
    ctx.fillText(text, 0, y);
  };
  return { rect, line, star, heart, palm, pointingHand, discoArm, glyph, word, label };
};
type TBrush = ReturnType<typeof brush>;

/** what a targeted emote's drawing and motion need to know about its moment */
type TScene = {
  emote: TEmote;
  elapsed: number;
  progress: number;
  top: number;
  /** which way the other one is, 1 right, -1 left */
  side: number;
  own: string;
  other: string;
  /** the peer relative to this player */
  peer?: { x: number; y: number; top: number };
};

const between = (value: number, from: number, to: number) => value > from && value < to;

const drawHighfive = (b: TBrush, { progress, top, side, peer, emote }: TScene) => {
  const palette = HIGHFIVE_PALETTES[emote.variation % 3];
  const own = palette[emote.role === 'target' ? 1 : 0];
  const meetX = peer ? Math.round(peer.x / 2) : side * 12;
  const level = peer ? Math.round((top + 8 + peer.y + peer.top + 8) / 2) : top + 8;
  let reach = 0;
  if (progress >= 0.12) reach = Math.min(1, (progress - 0.12) / 0.19);
  if (progress >= 0.46) reach = Math.max(0, 1 - (progress - 0.46) / 0.16);
  if (between(progress, 0.06, 0.64)) {
    const from = side * 7;
    const x = Math.round(from + (meetX - side * 3 - from) * reach);
    b.line(own, side * 4, top + 17, x - side * 5, level + 5, 3);
    b.palm(x, level, side, own);
  }
  if (between(progress, 0.3, 0.47)) {
    b.star(meetX, level - 1, progress < 0.34 ? 5 : 9, CREAM, GOLD);
    for (const way of [-1, 1]) b.line(own, meetX + way * 8, level - 10, meetX + way * 4, level - 6);
  }
  if (between(progress, 0.62, 0.86)) b.star(-side * 9, top + 3, 4, CREAM, own);
};

const drawBoop = (b: TBrush, { progress, top, side, own, other, emote }: TScene) => {
  let reach = 0;
  if (progress >= 0.1) reach = Math.min(1, (progress - 0.1) / 0.2);
  if (progress >= 0.43) reach = Math.max(0, 1 - (progress - 0.43) / 0.17);
  if (emote.role !== 'target') {
    const way = emote.role === 'self' ? -1 : side;
    const tip = emote.role === 'self' ? 14 - Math.floor(reach * 12) : way * (5 + Math.floor(reach * 10));
    b.pointingHand(tip, top + 10, way, own);
    if (progress < 0.18) b.star(way * 9, top + 7, 3 + Math.floor(progress * 18), '#a6d7ee', own);
  }
  if (emote.role === 'caster') return;
  if (between(progress, 0.28, 0.48)) {
    b.rect('#ee5d62', -1, top + 10, 3, 3);
    b.star(0, top + 11, progress < 0.36 ? 7 : 4, CREAM, other);
    b.rect(own, -7, top + 5, 2, 2);
    b.rect(other, 6, top + 3, 2, 2);
  }
  if (between(progress, 0.5, 0.9)) b.heart(0, top - 5 - Math.floor((progress - 0.5) * 10), '#f38cbf');
};

const drawSpotlight = (b: TBrush, { progress, top, side, other, emote }: TScene) => {
  if (emote.role === 'caster') {
    if (between(progress, 0.35, 0.72)) b.star(side * 8, top + 8, 5, '#ffffff', other);
    return;
  }
  const beamTop = top - 24;
  for (let y = beamTop; y < 0; y += 3) {
    const half = 2 + Math.floor((y - beamTop) / 7);
    const color = y % 2 ? '#8c702f' : GOLD;
    b.rect(color, -half, y, 2, 2);
    b.rect(color, half - 1, y, 2, 2);
  }
  for (const way of [-1, 1]) b.line('#8250aa', 0, beamTop, way * 14, -1);
  for (let i = -12; i <= 12; i += 4) b.rect(i % 8 ? '#da54a6' : GOLD, i, -2, 3, 2);
  if (progress > 0.58) b.word('TA-DA!', 0, beamTop - 9, GOLD);
  if (between(progress, 0.42, 0.7)) b.star(emote.beat % 2 ? -17 : 17, top + 8, 5, '#ffffff', other);
};

const drawPocketstorm = (b: TBrush, { progress, elapsed, top, side, own, other, emote }: TScene) => {
  if (emote.role === 'caster') {
    if (progress < 0.5) b.star(side * 8, top + 6, 4, '#a6d7ee', '#4acae1');
    return;
  }
  const cloud = top - 16;
  b.rect('#37476c', -10, cloud, 20, 5);
  b.rect('#4b73b0', -14, cloud + 4, 28, 6);
  b.rect('#667fb2', -5, cloud - 3, 10, 7);
  if (between(progress, 0.18, 0.68))
    for (let i = 0; i < 6; i++)
      b.rect(i % 2 ? own : other, -12 + i * 5, cloud + 12 + ((Math.floor(elapsed / 70) * 4 + i * 7) % 28), 1, 4);
  if (between(progress, 0.31, 0.42)) {
    b.line('#ffffff', 2, cloud + 9, -3, top + 9, 2);
    b.line(GOLD, -3, top + 9, 2, top + 10, 2);
  }
  if (progress > 0.68) {
    b.line('#63bd65', 12, -1, 12, -12);
    b.star(12, -14, 4, GOLD, '#da54a6');
    b.word('BLOOM!', 0, cloud - 10, '#da54a6');
  }
};

// mirrordance's steps: is the left, right arm up; undefined hides both
const DISCO_ARMS: ([boolean, boolean] | undefined)[] = [
  [false, false],
  [true, false],
  [false, true],
  [true, true],
  undefined,
  [false, false],
  [false, true],
  [true, false],
];

const drawMirrordance = (b: TBrush, { top, own, other, emote }: TScene) => {
  const beat = emote.beat % 8;
  const ball = top - 18 - Math.min(7, emote.beat * 2);
  b.line('#554861', 0, top - 38, 0, ball - 5);
  b.rect('#31263e', -5, ball - 5, 10, 10);
  b.rect('#8250aa', -4, ball - 4, 4, 4);
  b.rect('#4acae1', 0, ball - 4, 4, 4);
  b.rect('#da54a6', -4, ball, 4, 4);
  b.rect(CREAM, 0, ball, 4, 4);
  b.rect(own, beat % 2 ? -5 : 4, ball - 1, 2, 2);
  for (let i = -15; i <= 15; i += 10) {
    const tile = i / 5 + beat;
    b.rect(tile % 3 === 0 ? '#da54a6' : tile % 2 ? '#4acae1' : GOLD, i, -3, 7, 3);
  }
  b.line(beat % 2 ? own : other, -3, ball + 5, -22, -2);
  b.line(beat % 2 ? other : own, 3, ball + 5, 22, -2);
  const arms = DISCO_ARMS[beat];
  if (arms) b.discoArm(top, -1, arms[0], own), b.discoArm(top, 1, arms[1], other);
  else for (let i = 0; i < 4; i++) b.rect(i % 2 ? own : other, -18 + i * 10, top + 4 + i * 4, 7, 2);
  if (beat === 3) b.star(0, ball, 7, CREAM, GOLD);
  if (beat === 6) b.star(15, top, 4, '#ffffff', own);
  if (beat === 7) b.star(-15, top + 3, 5, '#ffffff', own), b.word('DISCO!', 0, ball - 13, GOLD);
};

const drawJoy = (b: TBrush, { elapsed, emote }: TScene) => {
  const step = Math.floor(elapsed / 60);
  if (step < 3 || step >= 23) return;
  const reach = step < 6 || step >= 20 ? 2 : step < 9 || step >= 17 ? 5 : 9;
  RAINBOW.forEach((color, band) => {
    for (const [x, y] of ARCH_POINTS.slice(9 - reach, 10 + reach)) b.rect(color, x, y + band * 2, 2, 2);
  });
  [...'JOY!'].forEach((letter, i) =>
    b.glyph(letter, -15 + i * 9, 3, RAINBOW[(i * 2 + emote.variation) % RAINBOW.length], 2),
  );
  if (reach === 9)
    for (let i = 0; i < 8; i++)
      b.rect(RAINBOW[(i + emote.variation) % RAINBOW.length], -20 + i * 6, i % 2 ? -8 : 8, 2, 2);
};

const SCENES: Record<string, (b: TBrush, scene: TScene) => void> = {
  highfive: drawHighfive,
  boop: drawBoop,
  spotlight: drawSpotlight,
  pocketstorm: drawPocketstorm,
  mirrordance: drawMirrordance,
  joy: drawJoy,
};

export const createEmotes = () => {
  const emotes = new Map<string, TEmote>();
  let eggs: TEgg[] = [];
  let anchors = new Map<string, TAnchor>();

  const stop = (id: string) => {
    const emote = emotes.get(id);
    emotes.delete(id);
    // a shared one ends for both
    if (emote?.peer && TARGETED.includes(emote.name) && emotes.get(emote.peer)?.peer === id)
      emotes.delete(emote.peer);
  };

  /** play_cosmetic_emote, on a socket `emote` */
  const start = (
    name: string,
    id: string,
    target: string | undefined,
    direction: number,
    given: number | undefined,
    fx: TFxEngine,
  ) => {
    const at = anchors.get(id);
    if (!at) return;
    if (name === 'hearts_single') return fx.startAnim(id, name);
    if (name === 'drop_egg') {
      eggs.push({ x: at.x, y: at.y + 1, start: Date.now(), item: EGGS[Math.floor(Math.random() * EGGS.length)] });
      return fx.shake(id, 'hard');
    }
    if (!DURATIONS[name]) return;
    const peer = target && target !== id && anchors.has(target) ? target : undefined;
    if (name === 'ikissyou') {
      const kisses = [...emotes.values()].filter((emote) => emote.name === name && emote.peer === peer);
      if (!peer || kisses.length >= MAX_KISSES) return;
    }
    const variation = (given ?? Math.floor(Math.random() * 3)) % 3;
    const begin = (who: string, role: TEmote['role'], other?: string) => {
      const { x, y, h } = anchors.get(who)!;
      const duration = name === 'fart' ? FARTS[variation].duration : DURATIONS[name];
      const emote = { name, start: Date.now(), duration, variation, role, peer: other, x, y, h, direction };
      stop(who);
      emotes.set(who, { ...emote, beat: -1, isWalking: false });
    };
    // begin() ends what either was doing, so the pair starts only once both are free
    if (peer && TARGETED.includes(name)) stop(peer);
    begin(id, peer ? 'caster' : 'self', peer);
    if (peer && TARGETED.includes(name)) {
      const { x, y, h } = anchors.get(peer)!;
      emotes.set(peer, { ...emotes.get(id)!, role: 'target', peer: id, x, y, h });
    }
  };

  const sceneOf = (id: string, emote: TEmote): TScene => {
    const elapsed = Date.now() - emote.start;
    const at = anchors.get(id);
    const peerAt = emote.peer ? anchors.get(emote.peer) : undefined;
    const peer = at && peerAt && { x: peerAt.x - at.x, y: peerAt.y - at.y, top: -peerAt.h };
    const palette = PALETTES[emote.variation];
    const isTarget = emote.role === 'target';
    return {
      emote,
      elapsed,
      progress: elapsed / emote.duration,
      top: -(at?.h ?? emote.h),
      side: peer?.x ? Math.sign(peer.x) : isTarget ? -1 : 1,
      own: palette[isTarget ? 1 : 0],
      other: palette[isTarget ? 0 : 1],
      peer,
    };
  };

  /** @returns how the emote moves the body now, undefined without one */
  const pose = (id: string, isMoving?: boolean): TEmotePose | undefined => {
    const emote = emotes.get(id);
    if (!emote) return undefined;
    const { elapsed, progress, side } = sceneOf(id, emote);
    const result = { dx: 0, dy: 0, rotation: 0, headSway: 0 };
    if (progress >= 1) {
      emotes.delete(id);
      return undefined;
    }
    const beatMs = emote.name === 'mirrordance' ? 300 : 500;
    const beat = Math.floor(elapsed / beatMs);
    if (beat !== emote.beat) (emote.beat = beat), (emote.isWalking = !!isMoving);
    const wave = (turns: number) => Math.sin(progress * Math.PI * turns);
    const flip = (ms: number) => (Math.floor(elapsed / ms) % 2 ? -1 : 1);
    if (emote.name === 'wiggle') (result.dx = wave(10) * 1.4), (result.rotation = wave(8) * 0.055);
    else if (emote.name === 'headwiggle') result.headSway = wave(4) * 0.7 + wave(8) * 0.18;
    else if (emote.name === 'jump') result.dy = -wave(1) * 11;
    else if (emote.name === 'superjump') result.dy = -wave(1) * 24;
    else if (emote.name === 'joy') (result.dy = -Math.abs(wave(4)) * 4.5), (result.rotation = wave(6) * 0.04);
    else if (emote.name === 'sinisterlaugh') (result.dy = -Math.abs(wave(6)) * 1.5), (result.dx = wave(12) * 0.5);
    else if (emote.name === 'highfive' && !emote.isWalking) {
      if (progress < 0.12) result.dy = 2;
      else if (progress < 0.48) result.rotation = side * 0.035;
      else if (progress > 0.58) result.dy = -(Math.floor(elapsed / 110) % 2) * 2;
    } else if (emote.name === 'boop' && emote.role !== 'caster' && between(progress, 0.28, 0.48))
      result.rotation = flip(45) * 0.025;
    else if (emote.name === 'spotlight' && emote.role !== 'caster') {
      if (emote.isWalking) result.rotation = beat % 2 ? -0.02 : 0.02;
      else if (progress < 0.62) result.rotation = flip(180) * 0.06;
    } else if (emote.name === 'pocketstorm' && emote.role !== 'caster' && between(progress, 0.5, 0.72))
      result.rotation = flip(70) * 0.05;
    else if (emote.name === 'mirrordance') {
      const phase = (elapsed % beatMs) / beatMs;
      const half = phase < 0.5 ? -1 : 1;
      const [dx, dy, rotation] = [
        [0, phase < 0.7 ? 2 : 0, 0],
        [-2, 0, -0.055],
        [2, 0, 0.055],
        [0, -2, 0],
        [0, 0, half * 0.12],
        [0, 3, half * 0.035],
        [-1, 0, -0.045],
        [0, -2, 0.035],
      ][beat % 8];
      result.rotation = rotation;
      if (!emote.isWalking) (result.dx = dx), (result.dy = dy);
    }
    return result;
  };

  const drawSheet = (
    ctx: CanvasRenderingContext2D,
    name: string,
    frame: number,
    x: number,
    y: number,
  ) => {
    const def = G.animations[name];
    const image = getImage(def.file);
    if (!isReady(image)) return;
    const w = Math.floor(image.naturalWidth / def.frames);
    const h = image.naturalHeight;
    ctx.drawImage(image, frame * w, 0, w, h, Math.round(x - w / 2), Math.round(y - h / 2), w, h);
  };

  /** a kiss flies from the caster's lips to the target's, then plays out there */
  const drawKiss = (ctx: CanvasRenderingContext2D, emote: TEmote, elapsed: number) => {
    const target = anchors.get(emote.peer!);
    if (!target) return;
    const side = target.x >= emote.x ? 1 : -1;
    const from = { x: emote.x + side * 5, y: emote.y - emote.h + 8 };
    const to = { x: target.x - side * 4, y: target.y - target.h + 8 };
    const t = Math.max(0, Math.min(1, (elapsed - 120) / 360));
    const y = from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * 3;
    drawSheet(ctx, 'ikissyou_fx', Math.min(9, Math.floor(elapsed / 120)), from.x + (to.x - from.x) * t, y);
  };

  const drawFart = (ctx: CanvasRenderingContext2D, emote: TEmote, elapsed: number) => {
    const { direction, variation } = emote;
    const fart = FARTS[variation];
    const step = Math.floor(elapsed / 75);
    // drifts away from where they were facing
    const way = direction === 1 ? 1 : direction === 2 ? -1 : 0;
    const drift = way ? way * 0.7 : variation % 2 ? -0.35 : 0.35;
    ctx.globalAlpha = Math.max(0, 1 - step / Math.ceil(fart.duration / 75));
    ctx.translate(
      emote.x + (way ? way * 8 : -2) + drift * step,
      emote.y - (direction === 0 ? 6 : 10) - (0.18 + variation * 0.04) * step,
    );
    for (let i = 0; i < fart.puffs; i++) {
      ctx.fillStyle = fart.colors[i % 3];
      ctx.beginPath();
      const x = way ? way * (i % 3) * 2 : ((i % 3) - 1) * 2;
      ctx.arc(x, -Math.floor(i / 3) * 2, 1 + (i % 3) * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    brush(ctx).label(fart.text, -7, fart.textColor);
  };

  const drawLaugh = (ctx: CanvasRenderingContext2D, emote: TEmote, elapsed: number, x: number) => {
    const step = Math.floor(elapsed / 75);
    ctx.globalAlpha = Math.max(0, Math.min(1, (20 - step) / 6));
    ctx.translate(x + (step % 2 ? 0.5 : -0.5), emote.y - emote.h + 4 - NAME_GAP - (0.25 + emote.variation * 0.03) * step);
    const b = brush(ctx);
    for (const way of [-1, 1])
      for (const [dx, dy] of [[9, -2], [11, 2]]) {
        b.rect('#7fd45a', way * dx - 1, dy, 3, 1);
        b.rect('#7fd45a', way * dx - 1 + (way > 0 ? 2 : 0), dy - 1, 1, 1);
      }
    b.label('HEHEHE', -5, '#9BE36F');
  };

  /** draws every running emote's art, over the bodies standing at `now` */
  const draw = (ctx: CanvasRenderingContext2D, now: Map<string, TAnchor>) => {
    anchors = now;
    eggs = eggs.filter(({ x, y, start, item }) => {
      const alpha = 1 - (Date.now() - start) * EGG_FADE_PER_MS;
      const sprite = weaponSprite(item, undefined, false);
      if (alpha <= 0) return false;
      if (!sprite) return true;
      ctx.globalAlpha = alpha;
      // half size, from a sprite rendered at 2x
      const size = sprite.width / 4;
      ctx.drawImage(sprite, x - size / 2, y - size, size, size);
      ctx.globalAlpha = 1;
      return true;
    });
    for (const [id, emote] of emotes) {
      const at = anchors.get(id);
      if (!at) {
        stop(id);
        continue;
      }
      const scene = sceneOf(id, emote);
      ctx.save();
      if (emote.name === 'makeawish')
        drawSheet(ctx, 'makeawish_overlay', Math.min(2, Math.floor(scene.elapsed / 900)), at.x, at.y - at.h - 10 - NAME_GAP);
      else if (emote.name === 'ikissyou') drawKiss(ctx, emote, scene.elapsed);
      else if (emote.name === 'fart') drawFart(ctx, emote, scene.elapsed);
      else if (emote.name === 'sinisterlaugh') drawLaugh(ctx, emote, scene.elapsed, at.x);
      else if (SCENES[emote.name]) {
        ctx.translate(at.x, at.y);
        ctx.rotate(pose(id, emote.isWalking)?.rotation ?? 0);
        if (emote.name === 'joy') ctx.translate(0, -at.h - 9 - NAME_GAP - Math.floor(scene.elapsed / 360));
        SCENES[emote.name](brush(ctx), scene);
      }
      ctx.restore();
    }
  };

  const clear = () => (emotes.clear(), (eggs = []));

  return { start, pose, draw, clear };
};

export type TEmoteEngine = ReturnType<typeof createEmotes>;
