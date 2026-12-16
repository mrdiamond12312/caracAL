import { directionOf } from '@/utils/sprites';

import type { TAnchor } from './ecuCombatText';
import type { TFxEngine } from './fx';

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
  ['rimeexposed', 'rimehelix_impact'],
  ['typing', 'typing'],
];

// conditions shown as a ring for as long as they last (player_effects_logic)
const CONDITION_EMBLEMS: [key: string, emblem: string][] = [
  ['darkblessing', 'dp1'],
  ['warcry', 'r1'],
];

/** The client's reaction to a socket `ui` or effect-bearing `disappear` */
export const playSkillFx = (
  event: API.TFx,
  anchors: Map<string, TAnchor>,
  fx: TFxEngine,
  say: TSay,
) => {
  const at = (id?: string) => (id ? anchors.get(id) : undefined);
  if (event.event === 'disappear') {
    const actor = at(event.id);
    // town, door and magiport exits: a transport where it stood
    if (actor && event.effect === 1) fx.mapEffect('transport', actor.x, actor.y);
    return;
  }
  const type = event.type ?? '';
  const link = LINKS[type];
  if (link) {
    const [color, anim, fromKey = 'from', toKey = 'to'] = link;
    const from = at(event[fromKey]);
    const to = at(event[toKey]);
    if (from && to) fx.line(from, to, color);
    if (anim && to) fx.startAnim(event[toKey], anim);
  }
  if (type === 'huntersmark') {
    const from = at(event.name);
    const to = at(event.id);
    if (from && to) fx.line(from, to, '#730E0B');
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
        if (from && to) fx.line(from, to, '#E58619');
      }
    }
  }
  if (type === 'alchemy') fx.startAnim(event.name, 'gold_anim');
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

/**
 * Animations the entity's own state drives: the town() channel, a teleport arrival, a blink,
 * and conditions with a looping sprite. Call once a frame per entity.
 */
export const createStateFx = (fx: TFxEngine) => {
  const seenMotion = new Map<string, string>();
  const seenTp = new Set<string>();
  const rings = new Set<string>();

  return (entity: API.TEntity, anchor: TAnchor) => {
    const id = entity.id;
    const channel = entity.c?.fishing || entity.c?.mining || entity.c?.pickpocket;
    if (channel && fx.channelSwing(id) && entity.c?.mining) {
      // assassin_smoke at the pickaxe's swing step 8, beside the body when facing sideways
      const side = { 1: -10, 2: 10 }[directionOf(entity.angle) as 1 | 2] ?? 0;
      fx.mapEffect('explode_p', anchor.x + side, anchor.y - 8, 8 * 16.6);
    }
    const town = !!entity.c?.town;
    if (town && !fx.hasAnim(id, 'transport')) fx.startAnim(id, 'transport');
    if (!town && fx.hasAnim(id, 'transport') && !entity.tp) fx.stopAnim(id, 'transport');
    // the client's appearing: transport runs until the alpha is back to 1, at most 900ms
    if (entity.tp && !seenTp.has(id)) {
      seenTp.add(id);
      fx.startAnim(id, 'transport');
      fx.startFade(id, 'appear');
      setTimeout(() => fx.stopAnim(id, 'transport'), 170);
    }
    if (!entity.tp) seenTp.delete(id);
    for (const [key, anim, mode] of CONDITION_ANIMS) {
      const on = !!entity.s?.[key];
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
    else if (!seenTp.has(id)) fx.stopFade(id);
    const motion = entity.motion;
    if (motion?.id && seenMotion.get(id) !== motion.id) {
      seenMotion.set(id, motion.id);
      if (motion.kind === 'arrival' || motion.kind === 'blink') {
        // the client plays it where the entity left from, then a burst where it lands
        fx.mapEffect('transport', anchor.x + motion.dx, anchor.y + motion.dy);
        fx.mapEffect(motion.kind === 'blink' ? 'explode_p' : 'block', anchor.x, anchor.y, 300);
      }
    }
  };
};
