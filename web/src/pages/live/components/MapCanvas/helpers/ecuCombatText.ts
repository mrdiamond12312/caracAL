import { installCombatText } from '@/lib/ecu/host/combatText';

import { conditionDisplayName, isConditionDebuff } from '@/lib/ecu/lib/gameIcon';
import { COINS, skillIcon } from '@/utils/sprites';

import { createTextLayout, keepClear, type TBox, type TLabel } from './textLayout';

/**
 * enhance-comm-ui's combat text, run unchanged against a small stand-in of the AL client:
 * the module wraps `d_text` / `step_d_texts`, listens to `socket` hits and builds `PIXI.Text`
 * objects; this file feeds it the live hits and draws those objects on the map canvas. Where they
 * go and how they are outlined is decided here, so a crowded fight stays readable.
 */

/** where an entity stands, where its sprite tops out, and its drawn size */
export type TAnchor = { x: number; y: number; top: number; w: number; h: number; isCharacter?: boolean };

type TStyle = {
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string;
  fill?: string | string[];
  fillGradientStops?: number[];
  align?: CanvasTextAlign;
};

// the client's palette entries the module maps back to its heal / mp styles
const CLIENT_COLORS = { heal: '#EE4D93', hp: '#FF2E46', mp: '#3A62CE', gold: 'gold' };
// the user's HUD face; the module's own pick is a mono face
const FONT = '"Inpin Hongmengti", Helvetica, sans-serif';

// one dark outline for every text: the module's are tinted like the fill, or white and glowing
const OUTLINE = '#16110d';
const OUTLINE_WIDTH = 3;
// a white rim around it marks the selected character's own numbers
const MINE_RIM_WIDTH = 6;
const ICON_SIZE = 12;
const ICON_GAP = 2;
// the module's scales run from illegible to shouting
const MIN_SCALE = 0.9;
const MAX_SCALE = 1.5;
const MAX_CALLOUT_SCALE = 1.1;
// a callout repeated within this counts up the one on screen; after it, that one has risen clear
const REPEAT_MS = 1500;

const measure = document.createElement('canvas').getContext('2d')!;
const fontOf = (style: TStyle) => `${style.fontWeight ?? 'bold'} ${style.fontSize ?? 14}px ${FONT}`;

/** Dark fills (mp, reflect, grey) mixed toward white until they stand off the outline */
const MIN_LUMA = 130;
const brighten = (color: string) => {
  const rgb = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
  const luma = rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114;
  // not a #rrggbb color gives NaN and stays as it is
  if (!(luma < MIN_LUMA)) return color;
  const mix = (MIN_LUMA - luma) / (255 - luma);
  return `rgb(${rgb.map((value) => Math.round(value + (255 - value) * mix)).join(' ')})`;
};

// conditions with a generic icon that one skill stands for
const CONDITION_SKILLS: Record<string, string> = { tangled: 'entangle', fingered: '4fingers' };

const LIFESTEAL = '\u{1F9DB}';

/** A debuff's own icon, which for Cursed or Marked is its skill's */
const debuffSkin = (key: string): string | undefined => {
  const skin = G.skills[CONDITION_SKILLS[key]]?.skin ?? G.conditions[key]?.skin;
  return G.positions[skin] ? skin : undefined;
};

/** What restored `amount`: the potion that gives as much, or else the regen skill */
const potionSkin = (kind: 'hp' | 'mp', amount: number): string | undefined => {
  const potion = Object.values<any>(G.items).find(
    (item) => item.type === 'pot' && item.gives?.some(([stat, given]: [string, number]) => stat === kind && given === amount),
  );
  return (potion ?? G.skills[`regen_${kind}`])?.skin;
};

/** The game icons shown before a text, in place of the module's emoji */
const skinsOf = (node: Node): string[] => {
  if (node.skins) return node.skins as string[];
  const meta = metaOf(node);
  if (meta?.color === 'gold') return [COINS];
  if (!meta || !(meta.icon || meta.blastCount)) return [];
  if (meta.icon === LIFESTEAL) return [G.conditions.mlifesteal.skin];
  // a ranger's healing arrow is a plain attack, its bow says more
  if (!node.skill || node.skill === 'attack') return [];
  return [G.skills[node.skill as string]?.skin ?? []].flat();
};
const iconSpace = (node: Node) => {
  const count = skinsOf(node).length;
  return count && count * ICON_SIZE + ICON_GAP;
};

/** The text as shown: "×7" targets, repeats counted, no "(+237)" last-hit suffix, thousands grouped */
const linesOf = (node: Node) =>
  String(node.plainText ?? node.text)
    .replace(skinsOf(node).length ? (metaOf(node)?.icon ?? '') : '', '')
    .replace(/(\d+)\u{1F47E} (\S+)/u, `×$1${node.critPack ? ' crit' : ''} $2`)
    .replace(/ \(\+\d+\)$/, '')
    .replace(/\d{4,}/g, (digits) => Number(digits).toLocaleString('en-US'))
    .concat(node.word ? ` ${node.word}` : '')
    .concat(node.repeats ? ` ×${Number(node.repeats) + 1}` : '')
    .split('\n');

/** The part of PIXI.DisplayObject / Container / Text the module touches */
class Node {
  text?: string;
  style: TStyle | null = null;
  x = 0;
  y = 0;
  alpha = 1;
  visible = true;
  rotation = 0;
  zIndex = 0;
  children: Node[] = [];
  parent: Node | null = null;
  destroyed = false;
  scale = {
    x: 1,
    y: 1,
    set: (x: number, y = x) => ((this.scale.x = x), (this.scale.y = y)),
  };
  anchor = {
    x: 0,
    y: 0,
    set: (x: number, y = x) => ((this.anchor.x = x), (this.anchor.y = y)),
  };
  position = { set: (x: number, y: number) => ((this.x = x), (this.y = y)) };
  [field: string]: unknown;

  addChild(child: Node) {
    child.parent?.removeChild(child);
    child.parent = this;
    this.children.push(child);
    return child;
  }

  addChildAt(child: Node, index: number) {
    child.parent?.removeChild(child);
    child.parent = this;
    this.children.splice(index, 0, child);
    return child;
  }

  getChildIndex(child: Node) {
    return this.children.indexOf(child);
  }

  removeChild(child: Node) {
    const at = this.children.indexOf(child);
    if (at >= 0) this.children.splice(at, 1);
    child.parent = null;
    return child;
  }

  destroy() {
    this.destroyed = true;
    this.parent?.removeChild(this);
    this.children.slice().forEach((child) => child.destroy());
  }

  updateText() {}

  /** unscaled size of the text, what PIXI reports before scale */
  getLocalBounds() {
    if (!this.style || this.text === undefined) return { x: 0, y: 0, width: 0, height: 0 };
    measure.font = fontOf(this.style);
    const lines = linesOf(this);
    const size = this.style.fontSize ?? 14;
    return {
      x: 0,
      y: 0,
      width: Math.max(...lines.map((line) => measure.measureText(line).width)) + OUTLINE_WIDTH + iconSpace(this),
      height: lines.length * size * 1.15 + OUTLINE_WIDTH,
    };
  }
}

class Text extends Node {
  constructor(text: string, style?: TStyle) {
    super();
    this.text = text;
    this.style = { ...style };
  }
}

/** What the module keeps on each floating text, the fields read here */
type TFloaterMeta = {
  followX: number;
  followY: number;
  baseScale: number;
  mergedAt?: number;
  blastCount?: number;
  /** the emoji the text starts with */
  icon?: string;
  mine?: boolean;
  color?: string;
  bornAt: number;
  /** status texts: whose head they belong to */
  anchor?: { entity: unknown };
};
const metaOf = (node: Node) => node.__ecuCombat as TFloaterMeta | undefined;

type TEntityNode = Node & {
  id: string;
  texts: Node[];
  _destroyed?: boolean;
  dead?: boolean;
};

type THandler = (data: unknown) => void;

/** what the module reads off `window` in a real client */
type TClientWindow = typeof window & Record<string, unknown>;

const drawText = (ctx: CanvasRenderingContext2D, node: Node) => {
  const style = node.style!;
  const size = style.fontSize ?? 14;
  const lines = linesOf(node);
  const lineHeight = size * 1.15;
  const { width, height } = node.getLocalBounds();
  // anchor is a fraction of the text box, like PIXI
  const left = -node.anchor.x * width;
  const top = -node.anchor.y * height;
  ctx.font = fontOf(style);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.lineJoin = 'round';
  ctx.lineWidth = OUTLINE_WIDTH;
  ctx.strokeStyle = OUTLINE;
  const fillOf = (lineTop: number) => {
    if (!Array.isArray(style.fill)) return brighten(style.fill ?? '#ffffff');
    // PIXI's vertical gradient fill, per line
    const gradient = ctx.createLinearGradient(0, lineTop, 0, lineTop + size);
    const stops = style.fillGradientStops ?? style.fill.map((_, i) => i / (style.fill!.length - 1));
    style.fill.forEach((color, i) => gradient.addColorStop(stops[i] ?? 1, brighten(color)));
    return gradient;
  };
  skinsOf(node).forEach((skin, i) => {
    const icon = skillIcon(skin, OUTLINE);
    if (!icon) return;
    const scale = ICON_SIZE / Math.max(icon.width, icon.height);
    const [w, h] = [icon.width * scale, icon.height * scale];
    ctx.drawImage(icon, left + i * ICON_SIZE + (ICON_SIZE - w) / 2, top + (height - h) / 2, w, h);
  });
  lines.forEach((line, i) => {
    const x = left + (width + iconSpace(node)) / 2;
    const y = top + OUTLINE_WIDTH / 2 + i * lineHeight;
    if (metaOf(node)?.mine) {
      ctx.lineWidth = MINE_RIM_WIDTH;
      ctx.strokeStyle = '#ffffff';
      ctx.strokeText(line, x, y);
      ctx.lineWidth = OUTLINE_WIDTH;
      ctx.strokeStyle = OUTLINE;
    }
    ctx.strokeText(line, x, y);
    ctx.fillStyle = fillOf(y);
    ctx.fillText(line, x, y);
  });
};

/** PIXI-style draw: position, rotation, scale and alpha compose down the tree */
const drawNode = (ctx: CanvasRenderingContext2D, node: Node) => {
  if (!node.visible || node.destroyed || node.alpha <= 0) return;
  ctx.save();
  ctx.translate(node.x, node.y);
  if (node.rotation) ctx.rotate(node.rotation);
  ctx.scale(node.scale.x, node.scale.y);
  ctx.globalAlpha *= node.alpha;
  if (node.style && node.text !== undefined && node.text !== '') drawText(ctx, node);
  // a floating text's children are twinkles, noise in a crowd
  if (!metaOf(node)) node.children.forEach((child) => drawNode(ctx, child));
  ctx.restore();
};

/** Cleave-like skills roll crit per mob */
const isCleaveCrit = (hit: API.THit) =>
  !!hit.crit && !hit.splash && (!!hit.aoe || hit.source === 'cleave');

/**
 * The module takes crits out of a cleave's total, one number each. Told they are splash of one
 * attack, it totals them apart from the rest.
 */
const asCritPack = (hit: API.THit): API.THit => ({
  ...hit,
  source: undefined,
  aoe: false,
  splash: true,
  pid: 'crit',
});

/** A skill's word for its hit (STAB!, PUNCH!, PURIFIED!), shown beside the number if it has one */
const hitWord = (hit: API.THit): string | undefined =>
  hit.damage || hit.heal ? G.projectiles[hit.projectile ?? '']?.hit_text?.[0] : undefined;

/** The stock client's `hit` handler, as d_text calls (game.js socket.on("hit")) */
const stockHitTexts = (client: TClientWindow, hit: API.THit) => {
  const entities = client.entities as Record<string, TEntityNode>;
  const dText = client.d_text as (message: string, target: unknown, args?: unknown) => void;
  const entity = hit.id ? entities[hit.id] : undefined;
  const owner = hit.hid ? entities[hit.hid] : undefined;
  const projectile = hit.projectile ? G.projectiles[hit.projectile] : undefined;
  let evade = false;
  let offsets = 0;
  if (hit.reflect) dText('REFLECT!', entity, { color: 'reflect', from: hit.hid, size: 'huge' });
  if (hit.evade)
    (evade = true), dText('EVADE', entity, { color: 'evade', size: 'huge', from: hit.hid });
  if (hit.miss)
    (evade = true), dText('OOPS', entity, { color: 'evade', size: 'huge', from: hit.hid });
  if (hit.avoid) {
    evade = true;
    const at = entity ?? { x: hit.x, y: hit.y, height: 14 };
    dText('AVOID', at, { color: 'evade', size: 'huge', from: hit.hid });
  }
  if (entity && hit.goldsteal)
    dText((hit.goldsteal > 0 ? '-' : '+') + Math.abs(hit.goldsteal), entity, {
      color: 'gold',
      from: hit.hid,
      y: -8,
    });
  if (entity && projectile && !evade && projectile.hit_text && !hitWord(hit)) {
    dText(projectile.hit_text[0], entity, {
      color: projectile.hit_text[1],
      size: 'huge',
      offset: -offsets * 25 - 10,
    });
    offsets += 1;
  }
  if (entity && projectile && !evade && projectile.kill_text && (entity.dead || hit.kill)) {
    dText(projectile.kill_text[0], entity, {
      color: projectile.kill_text[1],
      size: 'huge',
      offset: -offsets * 25 - 10,
    });
    offsets += 1;
  }
  if (hit.crit) {
    let disp = '2X';
    if (hit.crit > 2.9) disp = '3X';
    else if (hit.crit > 2.74) disp = '2.75X';
    else if (hit.crit > 2.44) disp = '2.5X';
    else if (hit.crit > 2.2) disp = '2.25X';
    dText(disp, entity, { color: 'crit', size: 'huge', from: hit.hid, offset: -offsets * 25 - 10 });
    offsets += 1;
  }
  if (entity && owner && hit.damage !== undefined && !evade) {
    if (hit.dreturn) dText('-' + hit.dreturn, owner, { color: 'red' });
    if (hit.damage > 0) dText('-' + hit.damage, entity, { color: 'red' });
  }
  if (entity && hit.heal !== undefined && !evade) {
    const y = hit.source === 'partyheal' || hit.source === 'selfheal' ? 16 : 0;
    dText('+' + hit.heal, entity, { color: CLIENT_COLORS.heal, y });
  }
};

export type TEntityState = API.TEntity & { anchor: TAnchor };

/** Installs the module once; one instance per page, like the real client */
export const createEcuCombatText = () => {
  const client = window as TClientWindow;
  const handlers: Record<string, THandler[]> = {};
  const socket = {
    _callbacks: {} as Record<string, THandler[]>,
    on(event: string, fn: THandler) {
      (handlers[event] ??= []).push(fn);
      this._callbacks['$' + event] = handlers[event];
    },
    off(event: string, fn: THandler) {
      handlers[event] = (handlers[event] ?? []).filter((handler) => handler !== fn);
    },
    emit(event: string, data: unknown) {
      (handlers[event] ?? []).slice().forEach((handler) => handler(data));
    },
  };
  const map = new Node();
  const nodes = new Map<string, TEntityNode>();
  const layout = createTextLayout();

  Object.assign(client, {
    PIXI: {
      Text,
      Container: Node,
      Point: class {
        constructor(
          public x = 0,
          public y = 0,
        ) {}
      },
    },
    map,
    entities: {},
    socket,
    colors: CLIENT_COLORS,
    character: { id: undefined, name: undefined, target: undefined },
    text_quality: 1,
    draw_trigger: (fn: () => void) => fn(),
    get_x: (entity: TEntityNode) => entity.real_x,
    get_y: (entity: TEntityNode) => entity.real_y,
    get_height: (entity: TEntityNode) => entity.aheight,
    sfx: () => undefined,
    // stock stubs the module wraps; our hit handler below plays the client's part
    d_text: () => undefined,
    step_d_texts: () => undefined,
  });
  installCombatText();

  /** keeps the module's entities in step with the frame being drawn */
  const sync = (entities: TEntityState[], focus: string | undefined, target?: string) => {
    const seen = new Set<string>();
    const registry = client.entities as Record<string, TEntityNode>;
    for (const entity of entities) {
      seen.add(entity.id);
      let node = nodes.get(entity.id);
      if (!node) {
        node = Object.assign(new Node(), { id: entity.id, texts: [] }) as TEntityNode;
        nodes.set(entity.id, node);
        map.addChild(node);
      }
      // the module reads the sprite's feet position, height and live conditions
      Object.assign(node, {
        name: entity.name ?? entity.id,
        type: entity.mtype ? 'monster' : 'character',
        mtype: entity.mtype,
        ctype: entity.ctype,
        x: entity.x,
        y: entity.y,
        real_x: entity.x,
        real_y: entity.y,
        aheight: entity.anchor.y - entity.anchor.top,
        height: entity.anchor.y - entity.anchor.top,
        hp: entity.hp,
        max_hp: entity.max_hp,
        s: entity.s ?? {},
        dead: !!entity.rip,
        _destroyed: false,
      });
      registry[entity.id] = node;
    }
    // gone from view: the module stops spawning on it, texts already up finish where it stood
    for (const [id, node] of nodes) {
      if (seen.has(id)) continue;
      node._destroyed = true;
      delete registry[id];
      if (!node.children.length) nodes.delete(id), map.removeChild(node);
    }
    client.character = { id: focus, name: focus, target, real_x: 0, real_y: 0 };
  };

  const ingest = (hits: API.THit[], texts: API.TText[]) => {
    // the module stashes the hits first (class tint, burn, AoE pack), then the client draws them;
    // all at once, or a pack's first mob also shows on its own
    for (const hit of hits) socket.emit('hit', isCleaveCrit(hit) ? asCritPack(hit) : hit);
    for (const hit of hits) {
      const before = new Set(map.children);
      stockHitTexts(client, hit);
      for (const node of map.children) {
        if (before.has(node)) continue;
        // splash is no skill of its own and keeps the module's 💥
        node.skill = hit.splash ? undefined : hit.source;
        node.critPack = isCleaveCrit(hit);
        if (/\d/.test(node.text ?? '')) node.word = hitWord(hit);
      }
    }
    for (const text of texts) {
      const args = { ...(text.args ?? {}) } as Record<string, unknown>;
      if (args.sz) args.size = args.sz;
      if (args.c) args.color = args.c;
      // xp gains are left out of the combat text, the HUD shows the xp bar
      if (args.color === 'xp' || /\bxp\b/i.test(text.message)) continue;
      const entity = text.id
        ? (client.entities as Record<string, TEntityNode>)[text.id]
        : undefined;
      const dText = client.d_text as (
        message: string,
        x: unknown,
        y?: unknown,
        args?: unknown,
      ) => void;
      const before = new Set(map.children);
      if (entity) dText(text.message, entity, args);
      else if (text.x !== undefined && text.y !== undefined)
        dText(text.message, text.x, text.y, args);
      // the server names potion and regen texts by their sound
      if (args.s !== 'hp' && args.s !== 'mp') continue;
      const skin = potionSkin(args.s, Number(text.message));
      for (const node of map.children) if (skin && !before.has(node)) node.skins = [skin];
    }
  };

  /** a client d_text on an entity on screen, for the skill effects' callouts */
  const say = (message: string, id: string, args: Record<string, unknown> = {}) => {
    const entity = (client.entities as Record<string, TEntityNode>)[id];
    if (entity) (client.d_text as (message: string, target: unknown, args?: unknown) => void)(message, entity, args);
  };

  /** swaps a debuff row's emoji for game icons; the module writes one emoji per debuff, in order */
  const dressDebuffs = (row: Node, owner: TEntityNode) => {
    const s = (owner.s ?? {}) as Record<string, unknown>;
    const keys = Object.keys(s).filter((key) => key !== 'burned' && s[key] && isConditionDebuff(key));
    const emoji = [...new Intl.Segmenter().segment(row.text ?? '')].map(({ segment }) => segment);
    // the module is a frame behind a change
    if (keys.length !== emoji.length) return;
    row.skins = keys.flatMap((key) => debuffSkin(key) ?? []);
    row.plainText = emoji.filter((_, i) => !debuffSkin(keys[i])).join('');
  };

  /** the same for its callout: "👁️ CURSED" */
  const dressCallout = (node: Node) => {
    const name = node.text?.split(' ').slice(1).join(' ');
    // by name, since the debuff itself can be over already
    const key = Object.keys(G.conditions).find(
      (condition) => isConditionDebuff(condition) && conditionDisplayName(condition).toUpperCase() === name,
    );
    const skin = key && debuffSkin(key);
    if (skin) (node.skins = [skin]), (node.plainText = name);
  };

  /** burn totals and debuff icons under the feet; where mobs stack, the biggest burn shows */
  const footLabels = () => {
    const labels: (TBox & { node: Node; owner: Node; burn: number })[] = [];
    for (const owner of nodes.values())
      for (const node of owner.children) {
        if (!node.visible) continue;
        if (!/\d/.test(node.text ?? '')) dressDebuffs(node, owner);
        const total = node.getLocalBounds();
        // the "tick / intensity" line hangs under the total
        const detail = node.children.find((child) => child.text?.includes(' / '));
        const under = detail?.getLocalBounds();
        const width = Math.max(total.width, under?.width ?? 0);
        const height = detail && under ? detail.y + under.height : total.height;
        const y = owner.y + node.y + height;
        const burn = Number(node.text?.replace(/,/g, '')) || 0;
        labels.push({ node, owner, burn, x: owner.x, y, w: width, h: height });
      }
    return keepClear(labels.sort((a, b) => b.burn - a.burn));
  };

  /** names and hp bars, which new texts keep off */
  const nameplates = (): TBox[] => {
    measure.font = fontOf({ fontSize: 8 });
    return [...nodes.values()].map((node) => {
      const top = node.y - Number(node.aheight);
      return node.type === 'monster'
        ? { x: node.x, y: top + 5, w: 28, h: 6 }
        : { x: node.x, y: top + 10, w: measure.measureText(String(node.name)).width + 10, h: 12 };
    });
  };

  /** steps every entity's floaters (the client's per-frame step_d_texts) and draws them */
  const draw = (ctx: CanvasRenderingContext2D) => {
    const step = client.step_d_texts as (entity: TEntityNode) => void;
    for (const node of nodes.values()) step(node);

    const feet = footLabels();
    for (const { node, owner } of feet) {
      ctx.save();
      ctx.translate(owner.x, owner.y);
      drawNode(ctx, node);
      ctx.restore();
    }

    const now = performance.now();
    const callouts: { node: Node; meta: TFloaterMeta }[] = [];
    const labels: (TLabel & { key: Node })[] = [];
    for (const node of map.children) {
      const meta = metaOf(node);
      if (!meta || node.alpha <= 0 || node.folded) continue;
      const callout = !/\d/.test(node.text ?? '');
      if (callout && meta.anchor) {
        if (!node.startedAt) dressCallout(node);
        node.startedAt ??= meta.bornAt;
        const first = callouts.find(
          (shown) =>
            shown.node.text === node.text &&
            shown.meta.anchor?.entity === meta.anchor?.entity &&
            meta.bornAt - Number(shown.node.startedAt) < REPEAT_MS,
        );
        if (first) {
          node.folded = true;
          first.node.repeats = Number(first.node.repeats ?? 0) + 1;
          // replays its pop and keeps it up as long as the repeat would have been
          first.meta.bornAt = meta.bornAt;
          continue;
        }
        callouts.push({ node, meta });
      }
      meta.baseScale = Math.min(
        callout ? MAX_CALLOUT_SCALE : MAX_SCALE,
        Math.max(MIN_SCALE, meta.baseScale),
      );
      // the module grows merged numbers by half, so minor hits would outgrow real ones
      meta.mergedAt = undefined;
      const { width, height } = node.getLocalBounds();
      const rim = meta.mine ? MINE_RIM_WIDTH - OUTLINE_WIDTH : 0;
      labels.push({
        key: node,
        x: meta.followX,
        y: meta.followY,
        w: (width + rim) * meta.baseScale,
        h: (height + rim) * meta.baseScale,
        column: callout,
        important: !!meta.mine || meta.blastCount !== undefined || meta.color === 'heal' || callout,
      });
    }
    for (const [key, at] of layout(labels, [...nameplates(), ...feet], now)) {
      const node = key as Node;
      (node.x = at.x), (node.y = at.y);
      drawNode(ctx, node);
    }
  };

  const clear = () => {
    for (const node of nodes.values()) node.destroy();
    nodes.clear();
    map.children = [];
    client.entities = {};
  };

  return { sync, ingest, say, draw, clear };
};
