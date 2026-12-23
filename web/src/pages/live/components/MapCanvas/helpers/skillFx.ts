import { directionOf, drawCharacter, skillIcon } from '@/utils/sprites';

import { createBeam, partyColors } from './beams';
import type { TAnchor } from './ecuCombatText';
import type { TFxEngine } from './fx';
import { hasEyeCandy } from './projectileTails';

type TPoint = { x: number; y: number };
type TSay = (message: string, id: string, args?: Record<string, unknown>) => void;

// line color and receiver animation of the client's ui events between two players (game.js socket.on("ui"))
const LINKS: Record<string, [color: string, anim?: string, from?: string, to?: string]> = {
  energize: ['mana', 'block'],
  mluck: ['mluck', 'mluck'],
  rspeed: ['#D4C392', 'rspeed'],
  reflection: ['#9488BF'],
  throw: ['#323232'],
  '4fingers': ['#6F62AE'],
  gold_sent: ['gold', undefined, 'sender', 'receiver'],
  item_sent: ['item', undefined, 'sender', 'receiver'],
  cx_sent: ['cx', undefined, 'sender', 'receiver'],
  swap: ['item', undefined, 'seller', 'buyer'],
};

// emblem rings the client puts on the skill's targets and on its user
const EMBLEMS: Record<string, [target: string, frames: number, user?: number]> = {
  agitate: ['rr1', 20, 10],
  stomp: ['br1', 30, 5],
  scare: ['j1', 5],
  command: ['b1', 33],
  pull: ['b1', 33],
  intervene: ['b1', 20],
};

// one-line callouts: [text, color, size, who it shows over]
const CALLOUTS: Record<string, [text: string, color: string, size?: string, on?: string]> = {
  magiport: ['Magiport!', '#3E97AA', 'huge', 'name'],
  '+M': ['+M', '#67D385', undefined, 'name'],
  level_up: ['LEVEL UP!', '#724A8F', 'huge', 'name'],
  mcourage: ['OMG!', '#B9A08C', 'huge', 'name'],
  mfrenzy: ['OMG!!', '#B9A08C', 'huge', 'name'],
  scare: ['BE GONE!', '#ff5817', 'huge', 'name'],
  huntersmark: ['X', '#730E0B', 'huge', 'id'],
  poisoned_resist: ['RESIST!', '#68B84B', undefined, 'id'],
  frozen_resist: ['RESIST!', '#66C1C8', undefined, 'id'],
  deepfreezed_resist: ['RESIST!', '#66C1C8', undefined, 'id'],
  burned_resist: ['RESIST!', '#B22F1A', undefined, 'id'],
  stunned_resist: ['RESIST!', 'crit', undefined, 'id'],
};

// how a ui event shakes an entity: [shake, the field with its id]
const SHAKEN: Record<string, [kind: string, on: string]> = {
  magiport: ['jump', 'name'],
  alchemy: ['hard', 'name'],
  '4fingers': ['mojo', 'from'],
  cleave: ['flurry', 'name'],
  stomp: ['dive', 'name'],
  fishing_start: ['minor', 'name'],
  mining_start: ['minor', 'name'],
  fishing_fail: ['quick', 'name'],
  mining_fail: ['quick', 'name'],
  dampened: ['quick', 'name'],
};

// paladin auras, played on everyone in `targets`
const AURAS = ['cleansing_light', 'guardians_oath', 'beacon_of_resolve'];

// trades with an npc, and which npc when the event names none
const TRADES: Record<string, [npcText: string, playerText: string, color: string, npc?: string]> = {
  '+$': ['+$', '-$', '#FFFFFF'],
  '-$': ['-$', '+$', '#FFFFFF'],
  '+$p': ['+$', '-$', '#7E65D3', 'secondhands'],
  '+$f': ['+$', '-$', '#7E65D3', 'lostandfound'],
};

const DISENGAGE: Record<string, string> = {
  'taunt redirect': 'GRR..',
  'command redirect': 'GRR..',
  'agitate redirect': 'GRRRR..',
  'pull redirect': 'GRRRR..',
  'absorb redirect': 'GRRR..',
  'intervene redirect': 'GRRR..',
  bored: 'EEP..',
  player_gone: 'EEP..',
  scare: 'EEP..',
};

// conditions the client shows as a looping animation on the entity (effects_logic, player_effects_logic)
const CONDITION_ANIMS: [key: string, anim: string, mode?: 'stun'][] = [
  ['stunned', 'stunned', 'stun'],
  ['tangled', 'tangle'],
  ['dampened', 'dampened'],
  ['hardshell', 'hardshell'],
  ['reflection', 'reflection'],
  ['rimeshell', 'rimeshell_cast'],
  ['invincible', 'invincible'],
  ['typing', 'typing'],
];

// conditions shown as a ring for as long as they last (player_effects_logic)
const CONDITION_EMBLEMS: [key: string, emblem: string][] = [
  ['darkblessing', 'dp1'],
  ['warcry', 'r1'],
];

/** The outline around a set of points: the rope cleave ties its targets with (monotone chain) */
const hullOf = (points: TPoint[]) => {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (list: TPoint[]) => {
    const chain: TPoint[] = [];
    for (const point of list) {
      for (; chain.length > 1; chain.pop()) {
        const [a, b] = chain.slice(-2);
        if ((b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x) > 0) break;
      }
      chain.push(point);
    }
    return chain.slice(0, -1);
  };
  return [...half(sorted), ...half([...sorted].reverse())];
};

// a square big enough for a body with hat and weapon, drawn at the map's 2x
const SHADOW_PX = 80;

/** Draws a character's running frames as silhouettes in one color, each painted once */
const shadowOf = (entity: API.TEntity, direction: number) => {
  const frames = new Map<string, HTMLCanvasElement>();
  return (ctx: CanvasRenderingContext2D, x: number, y: number, frame: number, color: string) => {
    const key = frame + color;
    let shadow = frames.get(key);
    if (!shadow) {
      shadow = document.createElement('canvas');
      shadow.width = shadow.height = SHADOW_PX * 2;
      const c = shadow.getContext('2d')!;
      c.imageSmoothingEnabled = false;
      c.scale(2, 2);
      drawCharacter(c, entity, frame, direction, SHADOW_PX / 2, SHADOW_PX - 16);
      c.globalCompositeOperation = 'source-atop';
      c.globalAlpha = 0.65;
      c.fillStyle = color;
      c.fillRect(0, 0, SHADOW_PX, SHADOW_PX);
      frames.set(key, shadow);
    }
    ctx.drawImage(shadow, x - SHADOW_PX / 2, y - SHADOW_PX + 16, SHADOW_PX, SHADOW_PX);
  };
};

/** The client's reaction to a socket `ui`, `light`, `upgrade`, `tavern` or effect-bearing `disappear` */
export const playSkillFx = (
  event: API.TFx,
  anchors: Map<string, TAnchor>,
  fx: TFxEngine,
  say: TSay,
  entities: Map<string, API.TEntity>,
) => {
  /** a fading copy of `id` in a random pose, as cleave and shadowstrike leave behind */
  const clone = (id: string, { x, y }: TPoint, isGray = false) => {
    const entity = entities.get(id);
    if (!entity) return;
    const [frame, direction] = [3, 4].map((count) => Math.floor(Math.random() * count));
    fx.ghost({ entity, x, y, frame, direction, alpha: 0.8, isGray });
  };
  const npcIds = (test: (npc: string) => boolean) =>
    [...entities.values()].filter(({ npc }) => npc && test(npc)).map(({ id }) => id);
  const at = (id?: string) => (id ? anchors.get(id) : undefined);
  /** the skill's own beam if it has one, else the client's line; a party hat recolors either */
  const connect = (userId: string, from: TPoint, to: TPoint, color: string, width?: number) => {
    const party = partyColors(entities.get(userId));
    const beam = hasEyeCandy() ? createBeam(event.type ?? '', from, to, party) : undefined;
    const skin =
      event.type === 'rspeed'
        ? G.skills.rspeed.skin
        : event.item?.skin || G.items[event.item?.name]?.skin;
    if (beam && skin) beam.icon = () => skillIcon(skin, '#1a1a1a');
    const user = entities.get(userId);
    if (beam?.style.look === 'runner' && user) {
      const heading = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
      beam.shadow = shadowOf(user, directionOf(heading));
    }
    if (beam) fx.beam(beam);
    if (beam && !beam.style.hasLine) return;
    if (!party) return fx.line(from, to, color, width);
    fx.line({ x: from.x - 1, y: from.y - 1 }, { x: to.x - 1, y: to.y - 1 }, party[1]);
    fx.line(from, to, party[0]);
  };
  if (event.event === 'disappear') {
    const actor = at(event.id);
    if (actor && event.invis) fx.smoke('explode_p', actor.x, actor.y);
    // town, door and magiport exits: a transport where it stood
    if (actor && event.effect === 1) fx.mapEffect('transport', actor.x, actor.y);
    return;
  }
  const type = event.type ?? '';
  if (event.event === 'light') {
    const caster = at(event.name);
    if (!caster) return;
    say('LIGHT', event.name, { color: 'white' });
    for (const [id, anchor] of anchors)
      if (anchor.isCharacter && Math.hypot(anchor.x - caster.x, anchor.y - caster.y) < 300)
        fx.startAnim(id, 'light');
    return;
  }
  if (event.event === 'upgrade') {
    const isForge = type === 'upgrade' || type === 'compound';
    const role = isForge ? 'newupgrade' : type;
    const anim = isForge ? (event.success ? 'success' : 'failure') : 'exchange';
    for (const id of npcIds((npc) => G.npcs[npc]?.role === role)) fx.startAnim(id, anim);
    return;
  }
  if (event.event === 'tavern') {
    const color = { won: 'green', lost: 'red' }[type] ?? '#6E9BBE';
    say(type === 'lost' ? '-B' : '+B', event.name, { color });
    const player = at(event.name);
    if (player && type === 'won' && event.net >= 1e7) fx.confetti(player, event.net >= 1e8);
    if (player && type === 'lost' && event.gold >= 1e7) fx.smoke('explode_p', player.x, player.y);
    return;
  }
  const trade = TRADES[type];
  if (trade) {
    const [npcText, playerText, color, npcId = event.npc] = trade;
    for (const id of npcIds((npc) => npc === npcId)) say(npcText, id, { color });
    say(playerText, event.name, { color });
  }
  const shaken = SHAKEN[type];
  if (shaken && event[shaken[1]]) fx.shake(event[shaken[1]], shaken[0]);
  if (type === 'stomp' || type === 'scare')
    for (const id of event.ids ?? []) fx.shake(id, type === 'stomp' ? 'hard' : 'quick');
  if (event.direction !== undefined && (type === 'fishing_start' || type === 'mining_start'))
    fx.face(event.name, event.direction);
  if (AURAS.includes(type)) for (const id of event.targets ?? []) fx.startAnim(id, type);
  if (type === 'level_up') fx.celebrate(event.name);
  if (type === 'track') fx.startEmblem(event.name, 'o1', 5);
  if (type === 'fanofknives') fx.startEmblem(event.name, 'rr1', 5);
  const attacker = at(event.name);
  if (attacker && ['cleave', 'shadowstrike', 'fanofknives'].includes(type)) {
    const victims = ((event.ids ?? []) as string[]).flatMap((id) => at(id) ?? []);
    for (const victim of victims) {
      if (type === 'fanofknives') {
        connect(event.name, attacker, victim, '#4FB8AE', 2);
        continue;
      }
      const near = { x: (victim.x + attacker.x * 2) / 3, y: (victim.y + attacker.y * 2) / 3 };
      clone(event.name, near, type === 'shadowstrike');
      if (type === 'shadowstrike') clone(event.name, victim, true);
    }
    if (type === 'cleave') {
      const rope = hullOf([attacker, ...victims]);
      rope.forEach((point, i) => fx.line(point, rope[(i + 1) % rope.length], 'warrior'));
    }
  }
  const link = LINKS[type];
  if (link) {
    const [color, anim, fromKey = 'from', toKey = 'to'] = link;
    const from = at(event[fromKey]);
    const to = at(event[toKey]);
    if (from && to) connect(event[fromKey], from, to, color);
    if (anim && to) fx.startAnim(event[toKey], anim);
  }
  if (type === 'huntersmark') {
    const from = at(event.name);
    const to = at(event.id);
    if (from && to) connect(event.name, from, to, '#730E0B');
  }
  const callout = CALLOUTS[type];
  if (callout) {
    const [text, color, size, on = 'name'] = callout;
    say(text, event[on], { color, size });
  }
  const emblem = EMBLEMS[type];
  if (emblem) {
    const [name, frames, userFrames] = emblem;
    for (const id of event.ids ?? []) fx.startEmblem(id, name, frames);
    if (userFrames) fx.startEmblem(event.name, name, userFrames);
    if (type === 'pull') fx.startEmblem(event.name, 'b2', 10);
    if (type === 'intervene' && event.to) fx.startEmblem(event.to, 'c1', 50);
    if (['command', 'pull', 'intervene'].includes(type)) {
      const from = at(event.name);
      for (const id of event.ids ?? []) {
        const to = at(id);
        if (from && to) connect(event.name, from, to, '#E58619');
      }
    }
  }
  if (type === 'alchemy') {
    fx.startAnim(event.name, 'gold_anim');
    if (attacker) fx.coin(attacker.x, attacker.y);
  }
  if (type === 'restore_mp') say(`+${event.amount} MPX!`, event.id, { color: '#6585D3', size: 'huge' });
  if (type === 'mlevel')
    say(event.mult === -1 ? '-1' : '+1', event.id, { color: '#9C76D3', size: 'huge' });
  if (type === 'mheal') say(String(event.heal), event.id, { color: '#EE4D93', size: 'large' });
  if (type === 'disengage') say(DISENGAGE[event.cause] ?? 'FFT..', event.id, { color: '#84A1D1' });
  if (type === '+$$') {
    say('+$$', event.seller, { color: '#FFFFFF' });
    say('-$$', event.buyer, { color: '#FFFFFF' });
  }
};

// the client's appearing: transport runs until the alpha is back to 1
const ARRIVAL_MS = 170;

/**
 * Animations the entity's own state drives: the town() channel, a teleport arrival, a blink,
 * and conditions with a looping sprite. Call once a frame per entity.
 */
export const createStateFx = (fx: TFxEngine, say: TSay) => {
  const trailAt = new Map<string, number>();
  const exposed = new Set<string>();
  const seenMotion = new Map<string, string>();
  const arrivedAt = new Map<string, number>();
  const rings = new Set<string>();

  return (entity: API.TEntity, anchor: TAnchor) => {
    const id = entity.id;
    // charge, dash and flights leave a trail of copies
    const isFlying = fx.isTravelling(id);
    const every = isFlying ? 80 : entity.s?.dash ? 30 : entity.s?.charging ? 80 : 0;
    const now = Date.now();
    if (every && now - (trailAt.get(id) ?? 0) >= every) {
      trailAt.set(id, now);
      if (entity.s?.dash) fx.shake(id, 'dash');
      const direction = directionOf(entity.heading ?? entity.angle);
      fx.ghost({ entity, x: anchor.x, y: anchor.y - 1, frame: 1, direction, alpha: isFlying ? 0.28 : 0.8 });
    }
    if (entity.s?.sleeping && !fx.isShaking(id)) {
      fx.shake(id, 'sleep');
      if (Math.random() < 0.1) say('zZz', id, { color: 'white' });
    }
    // plays once as it starts, unlike the looping conditions below
    if (!entity.s?.rimeexposed) exposed.delete(id);
    else if (!exposed.has(id)) exposed.add(id), fx.startAnim(id, 'rimehelix_impact');
    const channel = entity.c?.fishing || entity.c?.mining || entity.c?.pickpocket;
    if (channel && fx.channelSwing(id) && entity.c?.mining) {
      // assassin_smoke at the pickaxe's swing step 8, beside the body when facing sideways
      const side = { 1: -10, 2: 10 }[directionOf(entity.angle) as 1 | 2] ?? 0;
      fx.smoke('explode_p', anchor.x + side, anchor.y - 8, 8 * 16.6);
    }
    // caracAL's client runs without graphics and never clears `tp`, so an arrival ends by time
    if (!entity.tp) arrivedAt.delete(id);
    else if (!arrivedAt.has(id)) {
      arrivedAt.set(id, now);
      fx.startAnim(id, 'transport');
      fx.startFade(id, 'appear');
    }
    const isArriving = now - (arrivedAt.get(id) ?? 0) < ARRIVAL_MS;
    const town = !!entity.c?.town;
    if (town && !fx.hasAnim(id, 'transport')) fx.startAnim(id, 'transport');
    if (!town && !isArriving && fx.hasAnim(id, 'transport')) fx.stopAnim(id, 'transport');
    const isGm = G.npcs[entity.npc ?? '']?.role === 'gm';
    for (const [key, name, mode] of CONDITION_ANIMS) {
      const anim = key === 'invincible' && isGm ? 'gm' : name;
      const on = !!entity.s?.[key] && !(key === 'stunned' && entity.s.fingered);
      if (on && !fx.hasAnim(id, anim)) fx.startAnim(id, anim, { mode });
      else if (!on && fx.hasAnim(id, anim)) fx.stopAnim(id, anim);
    }
    for (const [key, emblem] of CONDITION_EMBLEMS) {
      const ringKey = `${id}:${emblem}`;
      if (entity.s?.[key] && !rings.has(ringKey)) rings.add(ringKey), fx.startEmblem(id, emblem, 1200);
      else if (!entity.s?.[key] && rings.has(ringKey)) rings.delete(ringKey), fx.startEmblem(id, emblem, 0);
    }
    // revival channel: the revival glow, then a heal when it ends
    const reviving = !!entity.c?.revival;
    if (reviving && !fx.hasAnim(id, 'revival')) fx.startAnim(id, 'revival');
    else if (!reviving && fx.hasAnim(id, 'revival')) fx.stopAnim(id, 'revival'), fx.startAnim(id, 'heal');
    if (entity.s?.magiport) fx.startFade(id, 'magiport');
    else if (entity.s?.blink) fx.startFade(id, 'blink');
    else if (town) fx.startFade(id, 'town');
    else if (!isArriving) fx.stopFade(id);
    const motion = entity.motion;
    if (motion?.id && seenMotion.get(id) !== motion.id) {
      seenMotion.set(id, motion.id);
      if (motion.kind === 'arrival' || motion.kind === 'blink') {
        // the client plays it where the entity left from, then a burst where it lands
        fx.mapEffect('transport', anchor.x + motion.dx, anchor.y + motion.dy);
        const landsIn = fx.travel(id, motion);
        fx.mapEffect(motion.kind === 'blink' ? 'explode_p' : 'block', anchor.x, anchor.y, landsIn);
      } else if (motion.kind === 'lunge') fx.travel(id, motion);
    }
  };
};
