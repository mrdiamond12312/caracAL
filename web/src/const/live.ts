// caracAL relays adventure.land's images same-origin, so canvases that draw them stay readable
export const AL_ORIGIN = '/al';

/** the client's green for a player who is not afk */
export const ACTIVE_COLOR = '#34bf15';

export const MAP_SCALE = 2;

export const FOCUS_CYCLE_MS = 10_000;

export const STORAGE_POLL_MS = 5_000;

export const BANK_CACHE_KEY = 'cstore_bankCache';

export const LOG_LEVEL_COLOR: Record<number, string> = {
  20: 'text-neutral-400',
  30: 'text-neutral-100',
  40: 'text-amber-300',
  50: 'text-hud-hp',
  60: 'text-hud-hp',
};

// sprite sheet rows, as the client picks them from angle
export enum DIRECTION {
  down = 0,
  left = 1,
  right = 2,
  up = 3,
}

/** The client's render_slots grid, row by row: slot, empty-slot silhouette, its opacity */
export const EQUIPMENT_LAYOUT: [slot: string, shade: string, opacity: number][] = [
  ['earring1', 'shade_earring', 0.4],
  ['helmet', 'shade_helmet', 0.5],
  ['earring2', 'shade_earring', 0.4],
  ['amulet', 'shade_amulet', 0.4],
  ['mainhand', 'shade_mainhand', 0.36],
  ['chest', 'shade_chest', 0.4],
  ['offhand', 'shade_offhand', 0.4],
  ['cape', 'shade20_cape', 0.4],
  ['ring1', 'shade_ring', 0.4],
  ['pants', 'shade_pants', 0.5],
  ['ring2', 'shade_ring', 0.4],
  ['orb', 'shade20_orb', 0.4],
  ['belt', 'shade_belt', 0.4],
  ['shoes', 'shade_shoes', 0.5],
  ['gloves', 'shade_gloves', 0.4],
  ['elixir', 'shade20_elixir', 0.4],
];

export enum VIEW {
  map = 'Map',
  gear = 'Gear',
}

/** ECU's boss rule: cooperative monsters, and the crypt's bosses, which are not */
export const isBoss = (mtype?: string) =>
  !!mtype && (!!G.monsters[mtype]?.cooperative || /^a[1-8]$/.test(mtype));

/** the server drops a character over this many call costs (character.cc) */
export const CC_LIMIT = 200;

/** fill and text colour; they change where the bots' scripts start to hold back */
export const callCostTone = (cc: number) =>
  cc >= 125
    ? ['bg-red-500', 'text-red-400']
    : cc >= 100
    ? ['bg-yellow-300', 'text-yellow-300']
    : ['bg-neutral-400', 'text-neutral-400'];
