type TPoint = { x: number; y: number };

// world pixels (the size of a sprite's pixel) around a bit's centre; o is the accent color
const SHAPES = {
  dot: ['#'],
  chunk: ['##', '##'],
  spark: [' # ', '###', ' # '],
  flake: ['# #', ' # ', '# #'],
  bubble: [' ## ', '#  #', '#  #', ' ## '],
  leaf: [' ##', '###', '## '],
  heart: ['## ##', '#####', ' ### ', '  #  '],
  clover: [' ## ## ', '#######', ' ##o## ', '  ooo  ', ' ##o## ', '#######', ' ## ## ', '    o  ', '     o '],
  bigClover: [
    '  ###   ###  ',
    '  #### ####  ',
    '###### ######',
    '###o## ##o###',
    '####o# #o####',
    ' #####o##### ',
    '     ooo     ',
    ' #####o##### ',
    '####o#o#o####',
    '###o##o##o###',
    '######o######',
    '  ####o####  ',
    '  ### o ###  ',
    '      oo     ',
    '       oo    ',
    '        oo   ',
  ],
  feather: ['       ###', '     ##o# ', '   ##o##  ', '  #oo##   ', ' #o##     ', ' o#       ', 'o         '],
  gem: ['  #  ', ' ### ', '#####', ' ### ', '  #  '],
  coin: [' ### ', '#o###', '#o#o#', '###o#', ' ### '],
  gift: ['  oo oo  ', '   ooo   ', '####o####', 'ooooooooo', '####o####', '####o####', '####o####'],
  rock: [' ### ', '##o##', '#o###', ' ### '],
  shield: ['#####', '#####', '#####', ' ### ', '  #  '],
  bomb: ['# #', ' # ', '###', '###', ' # '],
  star: ['  #  ', '  #  ', '#####', '  #  ', '  #  '],
};

export type TShape = keyof typeof SHAPES;

export const shapeSize = (shape: TShape) => [SHAPES[shape][0].length, SHAPES[shape].length];

/** A shape in the current fill, on half pixels, which are whole ones on screen */
export const stamp = (
  ctx: CanvasRenderingContext2D,
  shape: TShape,
  x: number,
  y: number,
  accent?: string,
) => {
  const rows = SHAPES[shape];
  const atX = Math.round((x - rows[0].length / 2) * 2) / 2;
  const atY = Math.round((y - rows.length / 2) * 2) / 2;
  const fill = (mark: string) =>
    rows.forEach((row, dy) =>
      [...row].forEach((cell, dx) => cell === mark && ctx.fillRect(atX + dx, atY + dy, 1, 1)),
    );
  fill('#');
  if (accent) (ctx.fillStyle = accent), fill('o');
};

/** the Settings menu's switch; low performance mode turns it off too */
export const hasEyeCandy = () =>
  document.documentElement.matches('[data-eye-candy]:not([data-low-performance])');

type TTailStyle = {
  /** a ribbon that narrows to nothing: outer color, core color (both #rrggbb), width in px, how long it lasts */
  streak?: { outer: string; core: string; width: number; ms: number };
  /** pixel bits shed along the way */
  bits?: {
    shape: TShape;
    colors: string[];
    /** px of flight between two bits */
    every: number;
    ms: number;
    /** how fast they scatter, px/s */
    spread?: number;
    /** px/s downward; negative rises */
    fall?: number;
    /** bits wind around the path in two strands this far from it, instead of leaving from its middle */
    helix?: number;
    /** the colors each bit blows up in at the end, instead of shrinking away */
    blast?: string[];
  };
};

/**
 * The tail of each G.projectiles key, in its sprite's colors. One without an entry flies bare:
 * momentum, wmomentum, stone and stone_k on purpose.
 */
const TAILS: Record<string, TTailStyle> = {
  // arrows
  arrow: {
    streak: { outer: '#b8b09a', core: '#ffffff', width: 3, ms: 130 },
    bits: { shape: 'dot', colors: ['#e0fbff', '#5cc0f0'], every: 3, ms: 320, helix: 5 },
  },
  crossbowarrow: {
    streak: { outer: '#c9a227', core: '#fff4c4', width: 3, ms: 200 },
    bits: { shape: 'dot', colors: ['#e0fbff', '#5cc0f0'], every: 3, ms: 280, helix: 5 },
  },
  reunionarrow: {
    streak: { outer: '#e8b030', core: '#d8f6ff', width: 4, ms: 200 },
    bits: { shape: 'spark', colors: ['#ffe08a', '#6fd6c4'], every: 7, ms: 380, helix: 6 },
  },
  garrow: {
    streak: { outer: '#8a4fd0', core: '#ffd94a', width: 4, ms: 190 },
    bits: { shape: 'dot', colors: ['#ffd94a', '#b98cf0'], every: 3, ms: 320, helix: 5 },
  },
  poisonarrow: {
    streak: { outer: '#2f8f3a', core: '#a6f06a', width: 4, ms: 200 },
    bits: { shape: 'bubble', colors: ['#7fe05a', '#4cb848'], every: 9, ms: 520, helix: 7 },
  },
  pouch: {
    streak: { outer: '#ff5a10', core: '#fff0a0', width: 6, ms: 160 },
    bits: {
      shape: 'bomb',
      colors: ['#2b2630', '#453a42'],
      every: 24,
      ms: 750,
      spread: 5,
      fall: 45,
      blast: ['#fff0a0', '#ff8a1e', '#e0300a', '#5a4e4a'],
    },
  },
  firearrow: {
    streak: { outer: '#e0300a', core: '#ffc63a', width: 6, ms: 190 },
    bits: { shape: 'chunk', colors: ['#ffd94a', '#ff8a1e', '#e0300a'], every: 4, ms: 400, helix: 6 },
  },
  frostarrow: {
    streak: { outer: '#1e78f0', core: '#c8f4ff', width: 5, ms: 210 },
    bits: { shape: 'flake', colors: ['#c8f4ff', '#5cc0ff'], every: 6, ms: 420, helix: 8 },
  },
  supershot: {
    streak: { outer: '#c01030', core: '#ffe0d0', width: 9, ms: 280 },
    bits: { shape: 'spark', colors: ['#ff5a5a', '#ffd0b0'], every: 6, ms: 380, helix: 10 },
  },
  cupid: {
    streak: { outer: '#ff6f91', core: '#ffe4ea', width: 7, ms: 300 },
    bits: { shape: 'heart', colors: ['#ff2f55', '#ff9fb5', '#ffffff'], every: 9, ms: 850, spread: 20, fall: -24 },
  },

  // magic
  magic: {
    streak: { outer: '#f07850', core: '#ffe9a8', width: 6, ms: 230 },
    bits: { shape: 'dot', colors: ['#ffe9a8', '#ff9a6a'], every: 9, ms: 340, spread: 16 },
  },
  bigmagic: {
    streak: { outer: '#d01818', core: '#ffb070', width: 11, ms: 320 },
    bits: { shape: 'chunk', colors: ['#ffb070', '#ff6a20', '#d01818'], every: 7, ms: 460, spread: 24 },
  },
  wandy: {
    bits: { shape: 'spark', colors: ['#fff3a0', '#ffc81e', '#c88a10'], every: 8, ms: 420, spread: 18 },
  },
  pinky: {
    bits: { shape: 'spark', colors: ['#ffd0ea', '#ff5cb8', '#d0188a'], every: 8, ms: 420, spread: 18 },
  },
  magic_purple: {
    streak: { outer: '#7038c8', core: '#dcc0ff', width: 6, ms: 250 },
    bits: { shape: 'dot', colors: ['#dcc0ff', '#a070f0'], every: 9, ms: 380, spread: 16 },
  },
  arcane_needle: {
    streak: { outer: '#8a48f0', core: '#ffffff', width: 3, ms: 260 },
    bits: { shape: 'dot', colors: ['#c79aff', '#ff9af0'], every: 4, ms: 260, helix: 4 },
  },
  magic_divine: {
    streak: { outer: '#d8c878', core: '#ffffff', width: 6, ms: 270 },
    bits: { shape: 'star', colors: ['#ffffff', '#fff0b0'], every: 24, ms: 460, spread: 8 },
  },
  mmagic: {
    streak: { outer: '#4a0878', core: '#a050d8', width: 7, ms: 260 },
    bits: { shape: 'chunk', colors: ['#7a20b0', '#3c0860', '#8fa0d8'], every: 8, ms: 440, spread: 12 },
  },
  pmagic: {
    streak: { outer: '#2a38e0', core: '#a0f0ff', width: 6, ms: 250 },
    bits: { shape: 'dot', colors: ['#a0f0ff', '#4a80ff'], every: 8, ms: 360, spread: 16 },
  },
  fireball: {
    streak: { outer: '#d02000', core: '#ffc020', width: 9, ms: 240 },
    bits: { shape: 'chunk', colors: ['#ffe04a', '#ff8a10', '#e02a00'], every: 5, ms: 440, spread: 24, fall: -30 },
  },
  frostball: {
    streak: { outer: '#1c8a9c', core: '#b0f4ff', width: 8, ms: 260 },
    bits: { shape: 'flake', colors: ['#d8fbff', '#58c8dc'], every: 10, ms: 560, spread: 16, fall: 16 },
  },
  snowball: {
    bits: { shape: 'chunk', colors: ['#ffffff', '#d4eefb', '#a8cdf0'], every: 6, ms: 520, spread: 12, fall: 24 },
  },
  rimehelix: {
    bits: { shape: 'dot', colors: ['#e0fbff', '#5cc0f0'], every: 3, ms: 420, helix: 7 },
  },
  rimeshatter: {
    streak: { outer: '#2878c8', core: '#d0f6ff', width: 8, ms: 260 },
    bits: { shape: 'flake', colors: ['#e0fbff', '#5cc0f0'], every: 6, ms: 480, helix: 13 },
  },
  plight: {
    streak: { outer: '#e8d840', core: '#ffffe0', width: 6, ms: 420 },
    bits: { shape: 'spark', colors: ['#ffffe0', '#fff27a'], every: 7, ms: 700, spread: 10, fall: -10 },
  },
  curse: {
    bits: { shape: 'chunk', colors: ['#2c2838', '#566a98', '#3c3850'], every: 4, ms: 520, helix: 6 },
  },
  acid: {
    bits: { shape: 'bubble', colors: ['#d050c8', '#8a1f88'], every: 10, ms: 520, spread: 12, fall: 22 },
  },
  worldroot: {
    streak: { outer: '#a8641c', core: '#ffd070', width: 4, ms: 200 },
    bits: { shape: 'leaf', colors: ['#6fae3c', '#a4d05a', '#e09a30'], every: 13, ms: 620, spread: 14, fall: 18 },
  },

  // thrown and melee
  fanofknives: { streak: { outer: '#8fa4bc', core: '#ffffff', width: 3, ms: 140 } },
  dartgun: {
    bits: { shape: 'spark', colors: ['#fff3a0', '#ffc81e'], every: 12, ms: 420, spread: 12, fall: 20 },
  },
  quickpunch: { streak: { outer: '#5a48c0', core: '#c8b8ff', width: 9, ms: 150 } },
  quickstab: { streak: { outer: '#a030a8', core: '#ffc8f0', width: 4, ms: 210 } },
  shield_slam: {
    streak: { outer: '#b08a30', core: '#fff0b8', width: 12, ms: 170 },
    bits: { shape: 'spark', colors: ['#ffe9a0', '#e5c36a'], every: 13, ms: 320, spread: 30 },
  },
  smash: {
    bits: { shape: 'chunk', colors: ['#cbb892', '#9a8763', '#e6d9bc'], every: 4, ms: 420, spread: 26, fall: 18 },
  },
};

// a bit's last stretch, the share of its life it shrinks or blows up in
const END = 0.3;

type TBit = TPoint & { vx: number; vy: number; color: string; born: number };

export type TTail = {
  style: TTailStyle;
  path: (TPoint & { at: number })[];
  bits: TBit[];
  /** px flown so far */
  flown: number;
  /** a glowing weapon's color, for a soft ribbon behind the rest */
  glow?: string;
};

// a glow burns brighter than its color (glowPixels), so its ribbon does too
const lit = (color: string) =>
  `#${[1, 3, 5]
    .map((at) => Math.min(255, Math.round(parseInt(color.slice(at, at + 2), 16) * 1.6)))
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')}`;

export const createTail = (projectile: string, glow?: string): TTail | undefined =>
  Object.hasOwn(TAILS, projectile)
    ? { style: TAILS[projectile], path: [], bits: [], flown: 0, glow: glow && lit(glow) }
    : undefined;

/** Bits come per px flown, so a slow frame rate sheds as many */
export const growTail = (tail: TTail, to: TPoint, now: number) => {
  const from = tail.path[tail.path.length - 1];
  tail.path.push({ ...to, at: now });
  const length = from ? Math.hypot(to.x - from.x, to.y - from.y) : 0;
  if (!length) return;
  const before = tail.flown;
  tail.flown += length;
  if (!tail.style.bits) return;
  const { every, colors, spread = 0, fall = 0, helix } = tail.style.bits;
  const [nx, ny] = [-(to.y - from.y) / length, (to.x - from.x) / length];
  for (let n = Math.floor(before / every) + 1; n * every <= tail.flown; n++) {
    const share = (n * every - before) / length;
    const sway = helix ? Math.sin((n * every) / 9) * helix : 0;
    for (const side of helix ? [sway, -sway] : [0])
      tail.bits.push({
        x: from.x + (to.x - from.x) * share + nx * side,
        y: from.y + (to.y - from.y) * share + ny * side,
        vx: (Math.random() * 2 - 1) * spread,
        vy: (Math.random() * 2 - 1) * spread + fall,
        color: colors[n % colors.length],
        born: from.at + (now - from.at) * share,
      });
  }
};

/** A ribbon along the last `ms` of the path, narrowing and fading towards its old end */
export const drawRibbon = (
  ctx: CanvasRenderingContext2D,
  wholePath: TTail['path'],
  now: number,
  { color, width, alpha, ms }: { color: string; width: number; alpha: number; ms: number },
) => {
  const path = wholePath.filter(({ at }) => now - at < ms);
  if (path.length < 2) return;
  const head = path[path.length - 1];
  const gradient = ctx.createLinearGradient(head.x, head.y, path[0].x, path[0].y);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, `${color}00`);
  ctx.fillStyle = gradient;
  ctx.globalAlpha = alpha * (1 - (now - head.at) / ms);
  const sides = path.map((point, i) => {
    const [a, b] = [path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]];
    const heading = Math.atan2(b.y - a.y, b.x - a.x);
    const half = (width / 2) * (1 - (now - point.at) / ms);
    const [nx, ny] = [-Math.sin(heading) * half, Math.cos(heading) * half];
    return { heading, half, left: [point.x + nx, point.y + ny], right: [point.x - nx, point.y - ny] };
  });
  const { heading, half } = sides[sides.length - 1];
  ctx.beginPath();
  for (const { left } of sides) ctx.lineTo(left[0], left[1]);
  // a round front, so a wide one has no hard edge
  ctx.arc(head.x, head.y, half, heading + Math.PI / 2, heading - Math.PI / 2, true);
  for (const { right } of sides.reverse()) ctx.lineTo(right[0], right[1]);
  ctx.fill();
};

/** Draws what is left of a tail; false once it has all faded */
export const drawTail = (ctx: CanvasRenderingContext2D, tail: TTail, now: number) => {
  const { streak, bits } = tail.style;
  const glowMs = tail.glow ? (streak ? streak.ms * 1.4 : 220) : 0;
  const pathMs = Math.max(streak?.ms ?? 0, glowMs);
  // the newest point stays, for a flying shot to grow from
  tail.path = tail.path.filter(
    ({ at }, i) => i === tail.path.length - 1 || now - at < pathMs,
  );
  tail.bits = tail.bits.filter(({ born }) => now - born < bits!.ms);
  const { path } = tail;
  const head = path[path.length - 1];
  ctx.save();
  if (tail.glow) {
    const width = (streak?.width ?? 5) + 9;
    // three on top of each other make a soft edge
    for (const [share, alpha] of [
      [1, 0.16],
      [0.75, 0.2],
      [0.5, 0.28],
    ])
      drawRibbon(ctx, path, now, { color: tail.glow, width: width * share, alpha, ms: glowMs });
  }
  if (streak) {
    const { outer, core, width, ms } = streak;
    drawRibbon(ctx, path, now, { color: outer, width, alpha: 0.55, ms });
    drawRibbon(ctx, path, now, { color: core, width: width * 0.4, alpha: 0.85, ms });
  }
  if (bits) {
    for (const { x, y, vx, vy, color, born } of tail.bits) {
      const left = 1 - (now - born) / bits.ms;
      if (bits.blast && left < END) {
        // stays where it hit: a flash, then pieces flying out in a ring
        const fallen = (bits.ms * (1 - END)) / 1000;
        const [hitX, hitY] = [x + vx * fallen, y + vy * fallen];
        const burst = 1 - left / END;
        const size = burst < 0.6 ? 2 : 1;
        ctx.globalAlpha = 1 - burst * 0.7;
        for (let i = 0; i < 8; i++) {
          const angle = (i * Math.PI) / 4;
          const reach = 2 + burst * (i % 2 ? 6 : 9);
          ctx.fillStyle = bits.blast[i % bits.blast.length];
          ctx.fillRect(
            Math.round((hitX + Math.cos(angle) * reach - size / 2) * 2) / 2,
            Math.round((hitY + Math.sin(angle) * reach - size / 2) * 2) / 2,
            size,
            size,
          );
        }
        if (burst < 0.4) {
          ctx.fillStyle = bits.blast[0];
          ctx.fillRect(Math.round(hitX) - 2, Math.round(hitY) - 2, 4, 4);
        }
        continue;
      }
      const age = (now - born) / 1000;
      ctx.fillStyle = color;
      ctx.globalAlpha = Math.min(1, left * 1.6);
      // the last stretch is a single pixel, so bits shrink away
      stamp(ctx, left < END ? 'dot' : bits.shape, x + vx * age, y + vy * age);
    }
  }
  ctx.restore();
  return tail.bits.length > 0 || (!!head && now - head.at < pathMs);
};
