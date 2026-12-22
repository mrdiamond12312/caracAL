import { TCardLine } from '@/components/HoverCard';

import { PROP_LINES } from './itemInfo';

const percent = (value: number) => `${Number(value.toFixed(2))}%`;
const whole = (value: number) => Math.round(value).toLocaleString();

/** field on the live entity, its label and colour in PROP_LINES, how the character sheet writes it */
const STATS: [field: string, prop: keyof typeof PROP_LINES, format: (value: number) => string][] = [
  ['attack', 'attack', whole],
  ['frequency', 'frequency', (value) => whole(value * 100)],
  ['range', 'range', whole],
  ['armor', 'armor', whole],
  ['resistance', 'resistance', whole],
  ['speed', 'speed', whole],
  ['crit', 'crit', percent],
  ['evasion', 'evasion', percent],
  ['avoidance', 'avoidance', percent],
  ['reflection', 'reflection', percent],
  ['dreturn', 'dreturn', percent],
  ['lifesteal', 'lifesteal', percent],
  // multipliers, 1 without any bonus
  ['goldm', 'gold', (value) => percent(value * 100)],
  ['luckm', 'luck', (value) => percent(value * 100)],
  ['xpm', 'xp', (value) => percent(value * 100)],
];

/** The stats a unit has; what the feed does not send is left out */
export const unitLines = (unit: Record<string, any>): TCardLine[] =>
  STATS.filter(([field]) => typeof unit[field] === 'number' && unit[field]).map(
    ([field, prop, format]) => ({
      label: PROP_LINES[prop][0],
      color: PROP_LINES[prop][1],
      value: format(unit[field]),
    }),
  );
