import { drawRibbon, shapeSize, stamp, type TShape } from './projectileTails';

type TPoint = { x: number; y: number };

type TBeamStyle = {
  /** what is shed or tossed */
  shape?: TShape;
  /** drawn its own way instead of with shapes */
  look?: 'mist' | 'luck' | 'mark' | 'wind' | 'runner';
  colors: string[];
  /** the shape's second color; a party hat uses its other one */
  accent?: string;
  /** px between two bits; one without is tossed over in an arc instead */
  every?: number;
  /** how many are tossed, one after another */
  count?: number;
  /** tossed both ways at once */
  isTrade?: boolean;
  /** how far they stray to the sides of the path, px */
  stray?: number;
  /** keeps the client's line under the bits */
  hasLine?: boolean;
};

/** What runs from the user to the target of each `ui` event the client draws as a bare line */
const BEAMS: Record<string, TBeamStyle> = {
  mluck: { look: 'luck', colors: ['#5fe04a', '#ffd84a'], accent: '#1f8f2a' },
  energize: { look: 'mist', colors: ['#7a68ff', '#a9b8ff', '#c9a4ff'] },
  rspeed: { look: 'wind', colors: ['#ffffff', '#f0dc9c'] },
  reflection: { shape: 'gem', colors: ['#c8bcf0', '#9488bf', '#ffffff'], every: 13, stray: 2 },
  throw: { shape: 'rock', colors: ['#6a6a6a', '#a8a8a8'] },
  '4fingers': { look: 'runner', colors: ['#a020ff', '#e23cff'] },
  gold_sent: { shape: 'coin', colors: ['#ffd700', '#fff2a0'], accent: '#a87400', count: 10 },
  item_sent: { shape: 'gift', colors: ['#3ea2b3', '#d8faff'] },
  swap: { shape: 'gift', colors: ['#3ea2b3', '#d8faff'], isTrade: true },
  cx_sent: { shape: 'gift', colors: ['#dc8bd4', '#fff0a8'] },
  huntersmark: { look: 'mark', colors: ['#e01c1c', '#e01c1c'] },
  command: { shape: 'gem', colors: ['#e58619', '#ffc070'], every: 14, hasLine: true },
  pull: { shape: 'bubble', colors: ['#e58619', '#ffc070'], every: 7 },
  intervene: { shape: 'shield', colors: ['#e58619', '#ffc070'], every: 17, stray: 2, hasLine: true },
};

// functions.js d_line's `party`
const PARTY_COLORS = [
  '#f80c12', '#ee1100', '#ff3311', '#ff4422', '#ff6644', '#ff9933', '#feae2d', '#ccbb33', '#d0c310',
  '#aacc22', '#69d025', '#22ccaa', '#12bdb9', '#11aabb', '#4444dd', '#3311bb', '#3b0cbd', '#442299',
];

/** d_line's party hat: whoever wears one, or holds the ornament staff, gets two random colors a line */
export const partyColors = (user?: Pick<API.TEntity, 'slots'>): string[] | undefined => {
  const { helmet, mainhand } = user?.slots ?? {};
  if (helmet?.name !== 'partyhat' && mainhand?.name !== 'ornamentstaff') return undefined;
  const first = Math.floor(Math.random() * PARTY_COLORS.length);
  const step = 1 + Math.floor(Math.random() * (PARTY_COLORS.length - 1));
  return [PARTY_COLORS[first], PARTY_COLORS[(first + step) % PARTY_COLORS.length]];
};

export type TBeam = {
  style: TBeamStyle;
  colors: string[];
  accent?: string;
  /** the real thing's icon once it has loaded: tossed instead of the shape, or shown on arrival */
  icon?: () => HTMLCanvasElement | undefined;
  /** draws the user's silhouette in a color, feet at x, y */
  shadow?: (ctx: CanvasRenderingContext2D, x: number, y: number, frame: number, color: string) => void;
  from: TPoint;
  to: TPoint;
  start: number;
};

export const createBeam = (
  type: string,
  from: TPoint,
  to: TPoint,
  colors?: string[],
  start = Date.now(),
): TBeam | undefined => {
  const style = BEAMS[type];
  return style && { style, colors: colors ?? style.colors, accent: colors ? undefined : style.accent, from, to, start };
};

// the bits appear one after another from the user to the target, then each floats up and fades
const REACH_MS = 220;
const BIT_MS = 700;

const TOSS_MS = 520;
const TOSS_GAP_MS = 45;
const POP_MS = 220;
const ICON_SCALE = 0.7;

/** Tossed from hand to hand in an arc, trailing sparkles, and popping into more where it is caught */
const drawToss = (ctx: CanvasRenderingContext2D, beam: TBeam, now: number) => {
  const { style, colors, from, to, start } = beam;
  const height = Math.min(50, 16 + Math.hypot(to.x - from.x, to.y - from.y) * 0.2);
  const spotAt = (share: number) => ({
    x: from.x + (to.x - from.x) * share,
    y: from.y + (to.y - from.y) * share - 12 - Math.sin(share * Math.PI) * height,
  });
  const count = style.count ?? 1;
  for (let i = 0; i < count; i++) {
    const age = now - start - i * TOSS_GAP_MS;
    const share = age / TOSS_MS;
    const pop = (age - TOSS_MS) / POP_MS;
    if (age < 0 || pop >= 1) continue;
    // a lone one is big enough for a long trail
    for (let step = count > 1 ? 3 : 9; step > 0; step--) {
      const behind = share - step * 0.045;
      if (behind < 0 || behind > 1) continue;
      const spot = spotAt(behind);
      ctx.fillStyle = colors[step % colors.length];
      ctx.globalAlpha = 1 - step / 10;
      const isSpark = count === 1 && step % 3 === 0;
      stamp(ctx, isSpark ? 'spark' : 'dot', spot.x, spot.y + Math.sin(step * 2.4) * 3);
    }
    if (pop >= 0) {
      ctx.globalAlpha = 1 - pop;
      for (let ray = 0; ray < 6; ray++) {
        ctx.fillStyle = colors[ray % colors.length];
        const reach = 3 + pop * (count > 1 ? 7 : 13);
        const [x, y] = [Math.cos((ray * Math.PI) / 3) * reach, Math.sin((ray * Math.PI) / 3) * reach];
        stamp(ctx, count > 1 ? 'dot' : 'spark', to.x + x, to.y - 12 + y);
      }
      continue;
    }
    const { x, y } = spotAt(share);
    ctx.globalAlpha = 1;
    const icon = beam.icon?.();
    if (icon) {
      const [w, h] = [icon.width * ICON_SCALE, icon.height * ICON_SCALE];
      ctx.drawImage(icon, x - w / 2, y - h / 2, w, h);
      continue;
    }
    ctx.fillStyle = colors[i % colors.length];
    stamp(ctx, style.shape!, x, y, beam.accent ?? colors[(i + 1) % colors.length]);
  }
  ctx.globalAlpha = 1;
  return now - start < (count - 1) * TOSS_GAP_MS + TOSS_MS + POP_MS;
};

// a neon tube: wide and faint around a bright one
const NEON_LAYERS: [width: number, alpha: number][] = [
  [9, 0.12],
  [5, 0.25],
  [2, 1],
];

const strokeNeon = (ctx: CanvasRenderingContext2D, path: Path2D, color: string, opacity: number) => {
  ctx.strokeStyle = color;
  for (const [width, alpha] of NEON_LAYERS) {
    ctx.lineWidth = width;
    ctx.globalAlpha = alpha * opacity;
    ctx.stroke(path);
  }
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 0.75;
  ctx.globalAlpha = 0.9 * opacity;
  ctx.stroke(path);
};

const MIST_REACH_MS = 220;
const MIST_MS = 1000;
const PUFF_PX = 32;
const puffs = new Map<string, HTMLCanvasElement>();

/** a soft round blot of the color, drawn once and then only scaled */
const puffOf = (color: string) => {
  let puff = puffs.get(color);
  if (!puff) {
    puff = document.createElement('canvas');
    puff.width = puff.height = PUFF_PX;
    const ctx = puff.getContext('2d')!;
    const half = PUFF_PX / 2;
    const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
    gradient.addColorStop(0, color);
    gradient.addColorStop(0.4, `${color}80`);
    gradient.addColorStop(1, `${color}00`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, PUFF_PX, PUFF_PX);
    puffs.set(color, puff);
  }
  return puff;
};

/** A stream of mana mist, thin at the user, gathering into a bright cloud on the target */
const drawMist = (ctx: CanvasRenderingContext2D, { colors, from, to, start }: TBeam, now: number) => {
  const age = now - start;
  if (age >= MIST_MS) return false;
  const reach = Math.min(1, age / MIST_REACH_MS);
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const length = Math.hypot(dx, dy) || 1;
  const left = Math.min(1, ((MIST_MS - age) / (MIST_MS - MIST_REACH_MS)) * 1.6);
  const blot = (color: string, x: number, y: number, size: number, alpha: number, stretch = 1) => {
    ctx.globalAlpha = alpha * left;
    ctx.drawImage(puffOf(color), x - (size * stretch) / 2, y - size / 2, size * stretch, size);
  };
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  const count = Math.min(60, Math.ceil(length / 3));
  // along the stream: x runs from the user to the target
  ctx.save();
  ctx.translate(from.x, from.y - 12);
  ctx.rotate(Math.atan2(dy, dx));
  for (let i = 0; i < count; i++) {
    // flows on towards the target for as long as it lasts
    const share = (i / count + age / 700) % 1;
    if (share > reach) continue;
    const aside = Math.sin(i * 2.4 + age / 160) * (1 + share * 5);
    blot(colors[i % colors.length], length * share, aside, 8 + share * 11, 0.5, 2.5);
    // a white heart, so it shines instead of fogging
    blot('#ffffff', length * share, aside * 0.5, 4 + share * 5, 0.28, 5);
  }
  ctx.restore();
  const gathered = Math.min(1, Math.max(0, (age - MIST_REACH_MS) / 200));
  if (gathered) {
    for (let i = 0; i < 9; i++) {
      const angle = i * 2.4 + age / 260;
      const far = (4 + (i % 3) * 4) * gathered;
      blot(colors[i % colors.length], to.x + Math.cos(angle) * far, to.y - 12 + Math.sin(angle) * far, 18, 0.6 * gathered);
    }
    blot('#ffffff', to.x, to.y - 12, 20, 0.7 * gathered);
    for (let i = 0; i < 6; i++) {
      const rise = (age / 500 + i / 6) % 1;
      ctx.fillStyle = i % 2 ? '#ffffff' : colors[i % colors.length];
      ctx.globalAlpha = (1 - rise) * left * gathered;
      stamp(ctx, i % 3 ? 'dot' : 'spark', to.x + Math.sin(i * 2.4) * 13, to.y - 4 - rise * 22);
    }
  }
  ctx.restore();
  return true;
};

/** 0 to 1 for a bit and what it decides: new for every cast, but the same each frame of it */
const randomOf = (start: number) => (i: number, what: number) => {
  const value = Math.sin((start % 9973) + i * 127.1 + what * 311.7) * 43758.5;
  return value - Math.floor(value);
};

const LUCK_REACH_MS = 260;
const LUCK_MS = 1300;
const edged = new Map<string, HTMLCanvasElement>();

/** a shape with an edge around it, so it stands off the ground; drawn once a color pair */
const edgedShape = (shape: TShape, color: string, accent: string, edge: string) => {
  const key = shape + color + accent + edge;
  let canvas = edged.get(key);
  if (!canvas) {
    canvas = document.createElement('canvas');
    const [w, h] = shapeSize(shape);
    canvas.width = w + 2;
    canvas.height = h + 2;
    const ctx = canvas.getContext('2d')!;
    const [x, y] = [canvas.width / 2, canvas.height / 2];
    ctx.fillStyle = edge;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) stamp(ctx, shape, x + dx, y + dy, edge);
    ctx.fillStyle = color;
    stamp(ctx, shape, x, y, accent);
    edged.set(key, canvas);
  }
  return canvas;
};

const drawCentred = (ctx: CanvasRenderingContext2D, image: HTMLCanvasElement, x: number, y: number, size: number) =>
  ctx.drawImage(
    image,
    x - (image.width * size) / 2,
    y - (image.height * size) / 2,
    image.width * size,
    image.height * size,
  );

/** grows past its size, then settles */
const popIn = (share: number) => {
  const grown = Math.max(0, Math.min(1, share));
  return grown * (1 + 0.35 * Math.sin(grown * Math.PI));
};

/** Twisting ribbons of light carry spinning clovers over; a giant one pops above the lucky target */
const drawLuck = (ctx: CanvasRenderingContext2D, beam: TBeam, now: number) => {
  const { colors, from, to, start } = beam;
  const age = now - start;
  if (age >= LUCK_MS) return false;
  const reach = Math.min(1, age / LUCK_REACH_MS);
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const left = Math.min(1, ((LUCK_MS - age) / (LUCK_MS - LUCK_REACH_MS)) * 2);
  // without a party hat only the ribbons and sparkles are gold
  const cloverColors = beam.accent ? [colors[0]] : colors;
  const random = randomOf(start);
  const clover = (i: number, x: number, y: number, size: number) => {
    const color = cloverColors[i % cloverColors.length];
    const accent = beam.accent ?? colors[(i + 1) % colors.length];
    drawCentred(ctx, edgedShape('bigClover', color, accent, '#0c2a10'), x, y, size);
  };
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  // along the way: x runs from the user to the target
  ctx.save();
  ctx.translate(from.x, from.y - 12);
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  ctx.rotate(angle);
  // the ribbons go first, the clovers stay for longer
  const ribbonLeft = Math.max(0, Math.min(1, (LUCK_MS * 0.7 - age) / 300));
  for (const side of [1, -1]) {
    const ribbon = new Path2D();
    for (let x = 0; x <= length * reach; x += 3)
      ribbon.lineTo(x, Math.sin(x / 13 - age / 110) * 7 * side * Math.sin((x / length) * Math.PI));
    strokeNeon(ctx, ribbon, colors[side > 0 ? 0 : 1], ribbonLeft);
  }
  const count = Math.floor(length / 16);
  for (let i = 0; i < count; i++) {
    // anywhere in its own stretch, so they scatter without piling up
    const share = (i + random(i, 0)) / count;
    const shown = age - share * LUCK_REACH_MS - random(i, 1) * 120;
    if (shown < 0) continue;
    ctx.save();
    ctx.translate(length * share, (random(i, 2) * 2 - 1) * 13);
    // leans its own way whichever way the beam points, and sways a little
    ctx.rotate(-angle + (random(i, 3) * 2 - 1) * 0.7 + Math.sin(age / 180 + i) * 0.12);
    ctx.globalAlpha = left;
    clover(i, 0, 0, (0.5 + random(i, 4) * 0.7) * Math.min(1, shown / 90));
    ctx.restore();
  }
  ctx.restore();

  const landed = age - LUCK_REACH_MS;
  if (landed > 0) {
    const [x, y] = [to.x, to.y - 34];
    const grown = Math.min(1, landed / 180);
    // golden rays turning behind it
    const shine = ctx.createRadialGradient(x, y, 0, x, y, 38);
    shine.addColorStop(0.3, colors[1]);
    shine.addColorStop(1, `${colors[1]}00`);
    ctx.fillStyle = shine;
    ctx.globalAlpha = 0.8 * left * grown;
    ctx.beginPath();
    for (let ray = 0; ray < 8; ray++) {
      const at = (ray * Math.PI) / 4 + age / 500;
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(at - 0.16) * 38 * grown, y + Math.sin(at - 0.16) * 38 * grown);
      ctx.lineTo(x + Math.cos(at + 0.16) * 38 * grown, y + Math.sin(at + 0.16) * 38 * grown);
    }
    ctx.fill();
    // little ones burst out and fall
    const fall = landed / 1000;
    for (let i = 0; i < 10; i++) {
      const at = i * 2.4;
      const [bitX, bitY] = [x + Math.cos(at) * 70 * fall, y + Math.sin(at) * 50 * fall - 30 * fall + 90 * fall * fall];
      ctx.globalAlpha = left;
      ctx.fillStyle = i % 2 ? colors[1] : colors[0];
      stamp(ctx, i % 2 ? 'spark' : 'clover', bitX, bitY, beam.accent ?? colors[1]);
    }
    ctx.globalAlpha = left;
    clover(0, x, y, 2 * popIn(landed / 180));
  }
  ctx.restore();
  return true;
};

const MARK_REACH_MS = 380;
const MARK_MS = 1900;
const MARK_STROKE_MS = 90;
const MARK_PX = 9;

/** A treasure map's dashed trail wandering over to the target, then an X painted at its feet */
const drawMark = (ctx: CanvasRenderingContext2D, { colors, from, to, start }: TBeam, now: number) => {
  const age = now - start;
  if (age >= MARK_MS) return false;
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const length = Math.hypot(dx, dy) || 1;
  const random = randomOf(start);
  // three detours on the way, each to a random side
  const stray = Math.min(45, length * 0.35);
  const stops = [from];
  for (let i = 1; i <= 3; i++) {
    const share = (i + random(i, 0) * 0.6 - 0.3) / 4;
    const aside = (random(i, 1) * 2 - 1) * stray;
    stops.push({
      x: from.x + dx * share - (dy / length) * aside,
      y: from.y + dy * share + (dx / length) * aside,
    });
  }
  stops.push(to);
  const drawnTo = Math.min(1, age / MARK_REACH_MS) * 48;
  const trail = new Path2D();
  for (let i = 0; i <= drawnTo; i++) {
    // a smooth curve through all the stops (Catmull-Rom), 12 points between two
    const leg = Math.min(3, Math.floor(i / 12));
    const t = i / 12 - leg;
    const [p0, p1, p2, p3] = [stops[leg - 1] ?? from, stops[leg], stops[leg + 1], stops[leg + 2] ?? to];
    const along = (axis: 'x' | 'y') =>
      p1[axis] +
      0.5 * t * (p2[axis] - p0[axis] +
        t * (2 * p0[axis] - 5 * p1[axis] + 4 * p2[axis] - p3[axis] +
          t * (3 * (p1[axis] - p2[axis]) + p3[axis] - p0[axis])));
    const [x, y] = [along('x'), along('y')];
    // stops short of the X
    if (Math.hypot(to.x - x, to.y - y) < MARK_PX * 1.6) break;
    trail.lineTo(x, y);
  }
  ctx.save();
  ctx.globalAlpha = Math.min(1, (MARK_MS - age) / 400);
  // a dark edge first, so it reads on any ground
  const paint = (path: Path2D, color: string, width: number) => {
    ctx.strokeStyle = '#2a0505';
    ctx.lineWidth = width + 1.5;
    ctx.stroke(path);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(path);
  };
  ctx.setLineDash([5, 4]);
  paint(trail, colors[0], 2.5);
  ctx.setLineDash([]);
  // the X lies on the ground, so it is wider than tall; one stroke, then the other
  const cross = new Path2D();
  for (const [i, side] of [1, -1].entries()) {
    const drawn = Math.min(1, (age - MARK_REACH_MS) / MARK_STROKE_MS - i);
    if (drawn <= 0) continue;
    const [x, y] = [-side * MARK_PX, -MARK_PX * 0.8];
    cross.moveTo(to.x + x, to.y + y);
    cross.lineTo(to.x + x - 2 * x * drawn, to.y + y - 2 * y * drawn);
  }
  paint(cross, colors[1], 5);
  ctx.restore();
  return true;
};

// what drawRibbon ages its points by; only the shares matter here
const SWEEP_MS = 100;

/** A tapering sweep through `count` points, thin at the first and full at the last */
const sweep = (
  ctx: CanvasRenderingContext2D,
  count: number,
  spotAt: (share: number) => TPoint | undefined,
  color: string,
  width: number,
  alpha: number,
) => {
  const path = [];
  for (let i = 1; i <= count; i++) {
    const spot = spotAt(i / count);
    if (spot) path.push({ ...spot, at: (i / count) * SWEEP_MS });
  }
  drawRibbon(ctx, path, SWEEP_MS, { color, width, alpha, ms: SWEEP_MS });
};

const WIND_REACH_MS = 280;
const WIND_MS = 1500;

/** Gusts carry feathers over and wind up around the target, under the skill's winged boot */
const drawWind = (ctx: CanvasRenderingContext2D, beam: TBeam, now: number) => {
  const { colors, from, to, start } = beam;
  const age = now - start;
  if (age >= WIND_MS) return false;
  const random = randomOf(start);
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const left = Math.min(1, (WIND_MS - age) / 400);
  ctx.save();
  // along the way: x runs from the user to the target
  ctx.save();
  ctx.translate(from.x, from.y - 14);
  ctx.rotate(Math.atan2(to.y - from.y, to.x - from.x));
  for (let i = 0; i < 9; i++) {
    const front = (age - random(i, 0) * 330) / 330;
    if (front < 0 || front > 1.6) continue;
    const reach = 0.3 + random(i, 2) * 0.25;
    const aside = (random(i, 1) * 2 - 1) * 15;
    sweep(
      ctx,
      18,
      (share) => {
        const at = front - reach * (1 - share);
        if (at < 0 || at > 1) return undefined;
        // drawn together towards the target
        return { x: length * at, y: aside * (1 - at * 0.4) + Math.sin(at * 7 + i * 2) * 4 };
      },
      colors[i % 2],
      3,
      0.95,
    );
  }
  const feather = edgedShape('feather', colors[0], colors[1], '#6b6048');
  for (let i = 0; i < 6; i++) {
    const at = (age - 60 - random(i, 3) * 260) / 480;
    if (at < 0 || at > 1) continue;
    ctx.save();
    ctx.globalAlpha = Math.min(1, (1 - at) * 3);
    ctx.translate(length * at, (random(i, 4) * 2 - 1) * 14 + Math.sin(at * 9 + i) * 4);
    ctx.rotate((random(i, 5) * 2 - 1) * 1.2 + Math.sin(at * 8 + i) * 0.4);
    drawCentred(ctx, feather, 0, 0, 0.7 + random(i, 6) * 0.4);
    ctx.restore();
  }
  ctx.restore();

  const landed = age - WIND_REACH_MS;
  if (landed > 0) {
    for (let i = 0; i < 3; i++) {
      const rise = (landed / 650 + i / 3) % 1;
      const turn = age / 110 + (i * Math.PI * 2) / 3;
      sweep(
        ctx,
        20,
        (share) => {
          const angle = turn + share * Math.PI * 1.2;
          return {
            x: to.x + Math.cos(angle) * (15 - rise * 3),
            y: to.y - 2 - rise * 34 + Math.sin(angle) * 5 - share * 5,
          };
        },
        colors[i % 2],
        3,
        0.9 * left * (1 - rise * 0.6),
      );
    }
    const boot = beam.icon?.();
    ctx.globalAlpha = left;
    if (boot) drawCentred(ctx, boot, to.x, to.y - 54 + Math.sin(age / 130) * 1.5, 1.2 * popIn(landed / 200));
  }
  ctx.restore();
  return true;
};

const RUN_MS = 380;
const TAP_MS = 110;
const RUNNER_MS = 1300;

/** The user's shadow dashes over and taps four chakra points up the target's body */
const drawRunner = (ctx: CanvasRenderingContext2D, beam: TBeam, now: number) => {
  const { colors, from, to, start } = beam;
  const age = now - start;
  if (age >= RUNNER_MS) return false;
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const run = Math.min(1, age / RUN_MS);
  // speeds up, then brakes at the target
  const at = run * run * (3 - 2 * run);
  const trailLeft = Math.min(1, (RUN_MS + 200 - age) / 200);
  ctx.save();
  if (trailLeft > 0) {
    for (let i = 0; i < 7; i++)
      sweep(
        ctx,
        12,
        (share) => {
          const behind = at - 0.06 - 0.32 * (1 - share);
          return behind > 0 ? { x: from.x + dx * behind, y: from.y + dy * behind - 5 - i * 4 } : undefined;
        },
        colors[i % 2],
        1.8,
        0.75 * trailLeft,
      );
    for (let copy = 6; copy >= 0; copy--) {
      const behind = at - copy * 0.085;
      if (behind < 0) continue;
      ctx.globalAlpha = (copy ? 0.5 - copy * 0.06 : 0.9) * trailLeft;
      const hop = Math.abs(Math.sin(behind * 14)) * 2;
      const frame = [0, 1, 2, 1][(Math.floor(age / 70) + copy) % 4];
      beam.shadow?.(ctx, from.x + dx * behind, from.y + dy * behind - hop, frame, colors[copy % 2]);
    }
  }
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const tapped = age - RUN_MS - i * TAP_MS;
    if (tapped < 0) continue;
    const y = to.y - 7 - i * 8;
    const ring = Math.min(1, tapped / 260);
    ctx.strokeStyle = ctx.fillStyle = colors[i % 2];
    ctx.globalAlpha = 1 - ring;
    ctx.lineWidth = 2.5 * (1 - ring) + 0.5;
    ctx.beginPath();
    ctx.arc(to.x, y, 3 + ring * 16, 0, Math.PI * 2);
    ctx.stroke();
    // the point keeps glowing until the end
    const glow = Math.min(1, (RUNNER_MS - age) / 350);
    ctx.globalAlpha = 0.45 * glow;
    ctx.beginPath();
    ctx.arc(to.x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = glow;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(to.x, y, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  // the last tap bursts
  const burst = (age - RUN_MS - 3 * TAP_MS) / 420;
  if (burst > 0 && burst < 1) {
    ctx.lineWidth = 2;
    ctx.globalAlpha = 1 - burst * 0.9;
    for (let i = 0; i < 12; i++) {
      const angle = (i * Math.PI) / 6 + 0.2;
      const [near, far] = [12 + burst * 14, 12 + burst * 14 + 12 * (1 - burst * 0.5)];
      ctx.strokeStyle = colors[i % 2];
      ctx.beginPath();
      ctx.moveTo(to.x + Math.cos(angle) * near, to.y - 18 + Math.sin(angle) * near);
      ctx.lineTo(to.x + Math.cos(angle) * far, to.y - 18 + Math.sin(angle) * far);
      ctx.stroke();
    }
  }
  ctx.restore();
  return true;
};

/** False once the last bit has faded */
export const drawBeam = (ctx: CanvasRenderingContext2D, beam: TBeam, now: number) => {
  const { style, colors, from, to, start } = beam;
  if (style.look === 'wind') return drawWind(ctx, beam, now);
  if (style.look === 'runner') return drawRunner(ctx, beam, now);
  if (style.look === 'mist') return drawMist(ctx, beam, now);
  if (style.look === 'luck') return drawLuck(ctx, beam, now);
  if (style.look === 'mark') return drawMark(ctx, beam, now);
  if (!style.every) {
    // what comes back is not the item the event names
    if (style.isTrade) drawToss(ctx, { ...beam, from: to, to: from, icon: undefined }, now);
    return drawToss(ctx, beam, now);
  }
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const length = Math.hypot(dx, dy) || 1;
  const count = Math.floor(length / style.every);
  for (let i = 0; i < count; i++) {
    const share = (i + 0.5) / count;
    const age = now - start - share * REACH_MS;
    if (age < 0 || age >= BIT_MS) continue;
    const left = 1 - age / BIT_MS;
    // scattered, but the same every frame
    const aside = Math.sin(i * 2.4) * (style.stray ?? 0);
    ctx.fillStyle = colors[i % colors.length];
    ctx.globalAlpha = Math.min(1, left * 1.8);
    stamp(
      ctx,
      // pops in and out as a pixel
      age < 40 || left < 0.12 ? 'dot' : style.shape!,
      from.x + dx * share - (dy / length) * aside,
      from.y + dy * share + (dx / length) * aside - (1 - left) * 8,
      beam.accent ?? colors[(i + 1) % colors.length],
    );
  }
  ctx.globalAlpha = 1;
  return now - start < REACH_MS + BIT_MS;
};
