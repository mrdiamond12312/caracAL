/** The client's item card, ported from common_functions.js calculate_item_properties and html.js render_item */

/** calculate_item_grade */
export const itemGrade = (def: any, level = 0) => {
  if (!(def.upgrade || def.compound)) return 0;
  const grades = def.grades || [9, 10, 11, 12];
  return grades.filter((at: number) => level >= at).length;
};

const NO_ROUND = new Set([
  'evasion', 'miss', 'reflection', 'dreturn', 'lifesteal', 'manasteal', 'attr0', 'attr1', 'crit',
  'critdamage', 'set', 'class', 'breaks',
]);
const STAT_MULT: Record<string, number> = { int: 1, str: 1, dex: 1, vit: 1, for: 1 };
const DOUBLEHAND = ['axe', 'basher', 'great_staff', 'pmace', 'scythe', 'bow', 'crossbow'];

/** calculate_item_properties, without class or map extras; `glitched` rolls are left out */
export const itemProperties = (item: { name: string; level?: number; p?: string; stat_type?: string }) => {
  const def = G.items[item.name];
  const prop: Record<string, any> = {};
  const add = (key: string, value: number) => (prop[key] = (prop[key] ?? 0) + value);
  if (item.p === 'shiny') {
    if (def.attack) add('attack', DOUBLEHAND.includes(def.wtype) ? 7 : 4);
    else if (def.stat) add('stat', 2);
    else if (def.armor) add('armor', 12), add('resistance', 10);
    else add('dex', 1), add('int', 1), add('str', 1);
  } else if (item.p && G.titles?.[item.p])
    for (const [key, value] of Object.entries(G.titles[item.p]))
      if (typeof value === 'number') add(key, value);
  const level = item.level ?? 0;
  const gain = def.upgrade || def.compound;
  if (gain) {
    prop.level = level;
    for (let i = 1; i <= level; i++) {
      let mult = 1;
      if (def.upgrade) mult = ({ 7: 1.25, 8: 1.5, 9: 2, 10: 3, 11: 1.25, 12: 1.25 } as any)[i] ?? 1;
      else mult = i >= 8 ? 3 : (({ 5: 1.25, 6: 1.5, 7: 2 } as any)[i] ?? 1);
      for (const [key, value] of Object.entries(gain) as [string, number][]) {
        add(key, key === 'stat' ? Math.round(value * mult) : value * mult);
        if (key === 'stat' && i >= 7) add('stat', 1);
      }
    }
  }
  if (level === 10 && prop.stat && def.tier >= 3) add('stat', 2);
  for (const [key, value] of Object.entries(def))
    if (typeof value === 'number' && key in PROP_LINES) add(key, value);
  for (const key in prop)
    if (!NO_ROUND.has(key) && typeof prop[key] === 'number') prop[key] = Math.round(prop[key]);
  if (def.stat && item.stat_type) {
    add(item.stat_type, prop.stat * (STAT_MULT[item.stat_type] ?? 1));
    prop.stat = 0;
  }
  return prop;
};

const pretty = (value: number) => Number(value.toFixed(2)).toLocaleString();
const plus = (value: number) => (value > 0 ? '+' : '') + pretty(value);

/** render_prop_lines, in the client's order: label, colour, how the value reads */
export const PROP_LINES: Record<string, [label: string, color: string, format?: (v: number) => string]> = {
  gold: ['Gold', 'gold', (v) => plus(v) + '%'],
  luck: ['Luck', '#5DE376', (v) => plus(v) + '%'],
  xp: ['XP', '#1E73DE', (v) => plus(v) + '%'],
  lifesteal: ['Lifesteal', '#9A1D27', (v) => pretty(v) + '%'],
  manasteal: ['Manasteal', '#353C9C', (v) => pretty(v) + '%'],
  evasion: ['Evasion', '#7AC0F5', (v) => pretty(v) + '%'],
  avoidance: ['Avoidance', '#7AC0F5', (v) => pretty(v) + '%'],
  miss: ['Miss', '#F36C6E', (v) => v + '%'],
  reflection: ['Reflection', '#B484E5', (v) => pretty(v) + '%'],
  dreturn: ['D.Return', '#E94959', (v) => pretty(v) + '%'],
  crit: ['Crit', '#E52967', (v) => pretty(v) + '%'],
  critdamage: ['Crit Damage', '#A8214E', (v) => '+' + pretty(v) + '%'],
  attack: ['Damage', '#DB2900'],
  range: ['Range', '#93A6A2', (v) => '+' + v],
  hp: ['HP', '#FF2E46'],
  str: ['Strength', '#F07F2F'],
  int: ['Intelligence', '#3E6EED'],
  dex: ['Dexterity', '#44B75C'],
  vit: ['Vitality', '#FF2E46'],
  for: ['Fortitude', '#5F3085'],
  mp: ['MP', '#3A62CE'],
  mp_cost: ['Attack MP Cost', '#3A62CE', (v) => plus(v)],
  mp_reduction: ['Skill MP Reduction', '#3A62CE', (v) => v + '%'],
  stat: ['Stat', 'grey'],
  armor: ['Armor', '#5C5D5E'],
  apiercing: ['A.Piercing', '#5C5D5E'],
  rpiercing: ['R.Piercing', '#6A5598'],
  resistance: ['Resistance', '#6A5598'],
  pnresistance: ['Poison Res.', '#68B84B'],
  firesistance: ['Fire Res.', '#B42B22'],
  fzresistance: ['Freeze Res.', '#69B1B6'],
  phresistance: ['Impact Res.', '#69B1B6'],
  stresistance: ['Status Res.', '#9FA7B6'],
  speed: ['Speed', '#36B89E', (v) => plus(v)],
  frequency: ['A.Speed', '#3BE681'],
  output: ['Damage Output', '#D93319', (v) => plus(v) + '%'],
  incdmgamp: ['Incoming Damage', '#D93319', (v) => v + '%'],
  stun: ['Stun', '#784224', (v) => v + '%'],
  explosion: ['Explosion', '#782D33', (v) => v + '%'],
  blast: ['Blast', '#685079', (v) => v + '%'],
  breaks: ['Breaks', '#782D33', (v) => pretty(v) + '%'],
  charisma: ['Charisma', '#4DB174'],
  awesomeness: ['Awesomeness', '#FFDE2F'],
  bling: ['Bling', '#A4E6FF'],
  cuteness: ['Cuteness', '#FD82F0'],
  courage: ['Courage', '#9E1813'],
  mcourage: ['M.Courage', '#4628A0'],
  pcourage: ['P.Courage', '#D19D32'],
};

const GRADE_LINE: [string, string][] = [
  ['', ''],
  ['High', '#696354'],
  ['Rare', '#6668AC'],
  ['Legendary', '#39A868'],
  ['Exalted', '#2875F9'],
];

/** render_item's name: X/Y/Z for upgrades +10..12, V/S/R for compounds +5..7 */
export const itemTitle = (item: { name: string; level?: number; p?: string }) => {
  const def = G.items[item.name];
  let name = def?.name ?? item.name;
  if (item.p) name = `${G.titles?.[item.p]?.title ?? item.p.charAt(0).toUpperCase() + item.p.slice(1)} ${name}`;
  const level = item.level ?? 0;
  if (level && def && (def.upgrade || def.compound)) name += ` +${levelLabel(def, level)}`;
  return name;
};

/** the level as the inventory badge and the name show it */
export const levelLabel = (def: any, level: number) => {
  if (def.type === 'booster') return level > 5 ? 'W' : 'ABCDE'[level - 1];
  if (def.upgrade) return ({ 10: 'X', 11: 'Y', 12: 'Z' } as any)[level] ?? String(level);
  if (def.compound) return ({ 5: 'V', 6: 'S', 7: 'R' } as any)[level] ?? String(level);
  return String(level);
};

/** html.js item_container: the `ulevelN` / `clevelN` colours from the client's CSS, else gray */
export const levelColor = (def: any, level: number, isPompous: boolean) => {
  let clevel = level;
  if (isPompous && def.compound && clevel === 3) clevel = 4;
  if (isPompous && def.upgrade && clevel === 7) clevel = 8;
  if (def.compound) return ({ 4: '#FFC949', 5: '#B753C7' } as any)[Math.min(clevel, 5)] ?? 'gray';
  return ({ 8: '#FFC949', 9: '#E64D31', 10: '#B753C7', 11: '#B753C7', 12: '#B753C7' } as any)[
    Math.min(clevel, 12)
  ] ?? 'gray';
};

/** the card's stat lines, coloured like the client's */
export const itemLines = (item: { name: string; level?: number; p?: string; stat_type?: string }) => {
  const def = G.items[item.name];
  if (!def) return [];
  const prop = itemProperties(item);
  const lines: { label: string; value: string; color: string }[] = [];
  for (const [key, [label, color, format]] of Object.entries(PROP_LINES)) {
    const value = prop[key];
    if (typeof value !== 'number' || !value) continue;
    lines.push({ label, color, value: format ? format(value) : pretty(value) });
  }
  const grade = itemGrade(def, item.level ?? 0);
  if (grade && def.type !== 'booster')
    lines.push({ label: 'Grade', value: GRADE_LINE[grade][0], color: GRADE_LINE[grade][1] });
  return lines;
};
