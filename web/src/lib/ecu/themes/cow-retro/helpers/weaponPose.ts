/**
 * How a weapon is held on the paperdoll, by the weapon alone. The user picked each from the frames
 * of the client's attack (`cosmetics_logic`): R faces right, F the viewer; 0 is at rest, 1 to 11
 * the swing. The numbers are the client's, unless a line says otherwise.
 */
export type TWeaponPose = {
  /** the bottom middle of the icon, in sprite pixels from between the feet */
  x: number;
  y: number;
  /** degrees clockwise about that point */
  turn: number;
  /** it swings from `turn` to here and back */
  turnTo?: number;
  isMirrored?: boolean;
  isBehind?: boolean;
  /** the body faces right; only the main hand decides */
  isSideways?: boolean;
  /** it sits on the weapon, in the air */
  isFlying?: boolean;
};

const AT_REST = { turn: 0, isBehind: true };
const RIGHT = { isSideways: true };

const R0: TWeaponPose = { x: -2, y: 6, ...AT_REST, ...RIGHT };
const F0: TWeaponPose = { x: 0, y: 6, ...AT_REST };
const LARGE: TWeaponPose = { ...R0, x: -4 };
const STAFF: TWeaponPose = { x: 6, y: 2, turn: 4.5, isMirrored: true, ...RIGHT };
const BURNING_STAFF: TWeaponPose = { x: 4, y: 2.5, turn: 13.5, isMirrored: true, ...RIGHT };
// from above the waist down into the hands
const SWORD: TWeaponPose = { x: 5, y: 3, turn: -45 };
// closer to the body, or its tip leaves the stage
const MAGIC_BLADE: TWeaponPose = { x: 2, y: 1.5, turn: 0, turnTo: 45, isMirrored: true, ...RIGHT };
// the client has it backwards
const DART_GUN: TWeaponPose = { x: 0, y: 10, turn: 54, isMirrored: true, ...RIGHT };
const PICKAXE: TWeaponPose = {
  x: 1,
  y: 4.5,
  turn: 0,
  isMirrored: true,
  isBehind: true,
  ...RIGHT,
};
// not a frame: it rides it, legs hanging down
const BROOM: TWeaponPose = { x: -7, y: 1, turn: 45, isMirrored: true, isFlying: true, ...RIGHT };

const POSE_OF_WTYPE: Record<string, TWeaponPose> = {
  dagger: { x: -1, y: 12, turn: 162 },
  fist: { x: -1, y: 12, turn: 99 },
  stars: { x: 2, y: 13, turn: 135 },
  staff: STAFF,
  wblade: MAGIC_BLADE,
  wand: { x: 0, y: 8, turn: -90, isBehind: true, ...RIGHT },
  bow: { x: 2, y: 5, turn: 4.5, isMirrored: true, ...RIGHT },
  sword: SWORD,
  axe: LARGE,
  basher: LARGE,
  dartgun: DART_GUN,
  rod: { x: -8, y: 9, turn: 45, isBehind: true, ...RIGHT },
  pickaxe: PICKAXE,
};

export type THeldWeapon = {
  name?: string;
  wtype?: string;
  isBurning?: boolean;
  isMainhand?: boolean;
  /** there is a weapon in each hand */
  isDual?: boolean;
};

/** Of the main hand; the other hand mirrors its own */
export const weaponPose = (weapon: THeldWeapon): TWeaponPose => {
  const { name, wtype, isBurning, isMainhand = true, isDual } = weapon;
  if (name === 'broom') return BROOM;
  if (wtype === 'staff' && isBurning) return BURNING_STAFF;
  if (wtype === 'sword' && !isMainhand) return F0;
  const pose = wtype && POSE_OF_WTYPE[wtype];
  // from the side, the second one would be behind the first
  return pose || (isDual || !wtype ? F0 : R0);
};
