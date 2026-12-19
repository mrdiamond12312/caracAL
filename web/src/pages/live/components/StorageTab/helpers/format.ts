/** What the bots' keys are called on screen; unknown keys are humanized */
export const KEY_TITLES: Record<string, string> = {
  scoutInfo: 'Boss scouting',
  realmSightings: 'Realm sightings',
  mageLocation: 'Mage position',
  entFieldReport: 'Field report',
  cryptDefeatedMobs: 'Crypt kills',
  cryptInstance: 'Crypt instance',
  lastCryptInstance: 'Last crypt',
  lastSeenDefeatableCryptBoss: 'Crypt boss in reach',
  currentParty: 'Party',
  rogueLastDeployed: 'Rogue last deployed',
  luringMobType: 'Luring',
  witchStock: 'Witch stock',
  witchGatherPlan: 'Witch gathering plan',
  witchCrackedDay: 'Witch cracked',
  witchBrewDone: 'Witch brew done',
  visitedSpawn: 'Visited spawns',
  activity: 'Activity',
  realmPings: 'Realm pings',
  npcSightings: 'NPC sightings',
  homeBossKills: 'Home boss kills',
  homeWindow: 'Home window',
  caveGathering: 'Cave gathering',
  cavalryNextCall: 'Cavalry next call',
  cavalryMobLevels: 'Cavalry mob levels',
  luckySlotTally: 'Lucky slot tally',
  partyPlan: 'Party plan',
  chestSources: 'Chests',
  deployedAt: 'Deployed',
  witchBag: 'Witch bag',
  info: 'Character status',
  realmBeat: 'Realm beat',
  cryptRun: 'Crypt runs',
  trickOrTreatLimit: 'Trick or treat limit',
};

/** Storage key without the set() prefix */
export const bareKey = (storeKey: string) => storeKey.replace(/^cstore_/, '');

/** The tab's sections, first match wins; keys are bare */
export const SECTIONS: [title: string, match: (key: string) => boolean][] = [
  ['Characters', (key) => /^(info|deployedAt|witchBag|chestSources|realmBeat)\b/.test(key)],
  ['Bosses & realms', (key) => /^(scoutInfo|realm|npcSightings|homeBoss|homeWindow)/.test(key)],
  ['Crypt & dungeons', (key) => /crypt|Instance$|Visits$|^cave|dungeon/i.test(key)],
  ['Merchant', (key) => /^(witch|cavalry|luckySlot|bank)/.test(key)],
  [
    'Party',
    (key) =>
      /^(currentParty|partyPlan|entFieldReport|mageLocation|rogue|luring|visitedSpawn)/.test(key),
  ],
  ['Other', () => true],
];

export const parse = (raw?: string) => {
  try {
    return raw === undefined ? undefined : JSON.parse(raw);
  } catch {
    return raw;
  }
};

/** lastCryptInstance -> Last crypt instance */
export const humanize = (key: string) => {
  // a capital first letter is a name or id (MerchantMooh, EUI), not a camelCase field
  if (/^[A-Z]/.test(key)) return key;
  const words = key
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

// field names that are also game ids (G.monsters.target is the Automatron)
const FIELD_WORDS = new Set([
  'target',
  'map',
  'in',
  'x',
  'y',
  'time',
  'at',
  'server',
  'type',
  'id',
]);

/** A stored value as the game would name it: monster, map, item, else as written */
export const nameOf = (value: string) =>
  G.monsters[value]?.name ?? G.maps[value]?.name ?? G.items[value]?.name ?? value;

/** A field or key: the tab's own titles, game names for ids like boss keys, else humanized */
export const labelOf = (key: string) =>
  KEY_TITLES[key] ??
  (FIELD_WORDS.has(key) ? undefined : nameOf(key) !== key ? nameOf(key) : undefined) ??
  humanize(key);

/** cstore_scoutInfo -> Boss scouting, info:Alice -> Alice status, witchBag:Bob -> Witch bag · Bob */
export const titleOf = (storeKey: string) => {
  const key = bareKey(storeKey);
  if (key.startsWith('info:')) return `${key.slice(5)} status`;
  const [head, ...rest] = key.split(':');
  return rest.length ? `${labelOf(head)} · ${rest.join(':')}` : labelOf(key);
};

const EPOCH_MIN = 1.5e12;
const EPOCH_MAX = 2.5e12;

/** @returns epoch ms when the value looks like a timestamp or a date string */
export const asTime = (value: unknown) => {
  if (typeof value === 'number' && value > EPOCH_MIN && value < EPOCH_MAX) return value;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) return Date.parse(value);
  if (typeof value === 'string' && /^\w{3} \w{3} \d{2} \d{4}/.test(value)) return Date.parse(value);
  return undefined;
};

const UNITS: [number, string][] = [
  [86_400_000, 'd'],
  [3_600_000, 'h'],
  [60_000, 'm'],
  [1_000, 's'],
];

/** 3m ago, in 2h 5m, now */
export const relative = (time: number, now = Date.now()) => {
  const diff = time - now;
  let left = Math.abs(diff);
  if (left < 5_000) return 'now';
  const parts: string[] = [];
  for (const [size, unit] of UNITS) {
    if (left >= size && parts.length < 2) {
      parts.push(`${Math.floor(left / size)}${unit}`);
      left %= size;
    }
  }
  return diff < 0 ? `${parts.join(' ')} ago` : `in ${parts.join(' ')}`;
};

/** item name -> count objects, drawn as icons */
export const isItemCounts = (value: Record<string, unknown>) => {
  const keys = Object.keys(value);
  return keys.length > 0 && keys.every((key) => G.items[key] && typeof value[key] === 'number');
};

/** { map, x, y } is a position, drawn as one line */
export const isPosition = (value: Record<string, unknown>) =>
  typeof value.map === 'string' && typeof value.x === 'number' && typeof value.y === 'number';
