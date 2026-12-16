/** Centered on `x`, standing on `y` */
export type TBox = { x: number; y: number; w: number; h: number };

/**
 * `important` labels are seated first and may look further for a free spot, `column` ones
 * rather stack above their owner than move aside
 */
export type TLabel = TBox & { key: object; important: boolean; column?: boolean };

type TSlot = { x: number; y: number; at: number; shownX: number; shownY: number };

// world px per ms, one speed for all so seated labels never catch each other
const RISE_SPEED = 0.012;
// a label with no free spot waits this long, then is left out: a late number misleads
const MAX_WAIT_MS = 400;
const EASE = 0.25;
const COLUMN = 18;
const ROW = 7;

const overlaps = (a: TBox, b: TBox) =>
  Math.abs(a.x - b.x) * 2 < a.w + b.w && a.y > b.y - b.h && b.y > a.y - a.h;

/** offsets around the hit, nearest first, up before down */
const spots = (columns: number, rows: number, sideCost = 1) => {
  const list: [number, number][] = [];
  for (let row = -2; row <= rows; row++)
    for (let column = -columns; column <= columns; column++) list.push([column * COLUMN, -row * ROW]);
  const cost = ([x, y]: [number, number]) => Math.hypot(x * sideCost, y > 0 ? y * 2 : y);
  return list.sort((a, b) => cost(a) - cost(b));
};
const NEAR = spots(2, 5);
const FAR = spots(5, 12);
const ABOVE = spots(5, 12, 4);

/** Seats each label on a free spot near its hit, where it stays while all rise together */
export const createTextLayout = () => {
  const slots = new Map<object, TSlot>();
  const firstSeen = new Map<object, number>();

  /** @returns where to draw each label; a label missing from it has no room */
  return (labels: TLabel[], obstacles: TBox[], now: number) => {
    const live = new Map(labels.map((label) => [label.key, label]));
    for (const key of firstSeen.keys()) if (!live.has(key)) firstSeen.delete(key), slots.delete(key);

    const taken: TBox[] = [];
    const seat = (label: TLabel, from: { x: number; y: number }, blocked: TBox[]) => {
      for (const [dx, dy] of label.column ? ABOVE : label.important ? FAR : NEAR) {
        const box = { x: from.x + dx, y: from.y + dy, w: label.w, h: label.h };
        if (!blocked.some((other) => overlaps(box, other))) return box;
      }
      return undefined;
    };

    for (const [key, slot] of slots) {
      const label = live.get(key)!;
      const y = slot.y - (now - slot.at) * RISE_SPEED;
      // a total that grew wider may now touch an older label: move over
      const box = seat(label, { x: slot.x, y }, taken);
      if (!box) {
        slots.delete(key);
        continue;
      }
      slot.x = box.x;
      slot.y += box.y - y;
      taken.push(box);
    }

    const waiting = labels
      .filter(({ key }) => !slots.has(key))
      .sort((a, b) => Number(b.important) - Number(a.important));
    for (const label of waiting) {
      if (!firstSeen.has(label.key)) firstSeen.set(label.key, now);
      if (now - firstSeen.get(label.key)! > MAX_WAIT_MS) continue;
      const box = seat(label, label, [...taken, ...obstacles]);
      if (!box) continue;
      taken.push(box);
      slots.set(label.key, { x: box.x, y: box.y, at: now, shownX: box.x, shownY: box.y });
    }

    const placed = new Map<object, { x: number; y: number }>();
    for (const [key, slot] of slots) {
      slot.shownX += (slot.x - slot.shownX) * EASE;
      slot.shownY += (slot.y - slot.shownY) * EASE;
      placed.set(key, { x: slot.shownX, y: slot.shownY - (now - slot.at) * RISE_SPEED });
    }
    return placed;
  };
};

/** Keeps the first of any boxes that overlap, for labels that cannot move */
export const keepClear = <T extends TBox>(boxes: T[]) => {
  const kept: T[] = [];
  for (const box of boxes) if (!kept.some((other) => overlaps(box, other))) kept.push(box);
  return kept;
};
