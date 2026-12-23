import { loadImage } from '@/utils/sprites';

// a painted map takes up to 50MB
const KEPT_MAPS = 3;

/**
 * Paints a map's tiles once into a canvas, the way the client's create_map lays them out.
 * shortcut: groups (trees, roofs) sit under the characters and animated water keeps frame 0
 */
const paintMap = async (mapName: string) => {
  const geo = G.geometry[mapName];
  const canvas = document.createElement('canvas');
  canvas.width = geo.max_x - geo.min_x;
  canvas.height = geo.max_y - geo.min_y;
  const ctx = canvas.getContext('2d')!;
  const tilesets = new Set<string>(geo.tiles.filter(Boolean).map((tile: any[]) => tile[0]));
  const sheets = new Map(
    await Promise.all(
      [...tilesets].map(async (name) => [name, await loadImage(G.tilesets[name].file)] as const),
    ),
  );

  // a tile is [set, x, y, width, height?]; the height is often null for square tiles
  const sizeOf = (index: number) => {
    const [, , , tw, th] = geo.tiles[index];
    return [tw, th ?? tw];
  };
  const draw = (index: number, x: number, y: number) => {
    const [set, tx, ty] = geo.tiles[index];
    const [tw, th] = sizeOf(index);
    ctx.drawImage(sheets.get(set)!, tx, ty, tw, th, x - geo.min_x, y - geo.min_y, tw, th);
  };
  // [tile, x1, y1, x2?, y2?] repeats the tile over the inclusive range when x2 is given
  const drawPlacement = ([index, x1, y1, x2, y2]: number[]) => {
    const [tw, th] = sizeOf(index);
    for (let x = x1; x <= (x2 ?? x1); x += tw)
      for (let y = y1; y <= (y2 ?? y1); y += th) draw(index, x, y);
  };

  if (geo.default !== undefined) {
    const [, , , rawSize] = geo.tiles[geo.default];
    const size = Array.isArray(rawSize) ? rawSize[0] : rawSize;
    for (let x = Math.floor(geo.min_x / size) * size; x < geo.max_x; x += size)
      for (let y = Math.floor(geo.min_y / size) * size; y < geo.max_y; y += size)
        draw(geo.default, x, y);
  }
  geo.placements.forEach(drawPlacement);
  (geo.groups ?? []).forEach((group: number[][]) => group.forEach(drawPlacement));
  return canvas;
};

/** @returns the painted map once ready, undefined until then */
export const getMapCanvas = (() => {
  // least recently shown first
  const maps = new Map<string, { canvas?: HTMLCanvasElement }>();
  return (mapName: string) => {
    if (!G.geometry[mapName]) return undefined;
    let entry = maps.get(mapName);
    if (!entry) {
      const fresh: { canvas?: HTMLCanvasElement } = (entry = {});
      paintMap(mapName).then((canvas) => {
        fresh.canvas = canvas;
        // the browser can wipe a canvas (GPU reset, memory pressure) and hands it back blank
        canvas.addEventListener('contextrestored', () => {
          if (maps.get(mapName) === fresh) maps.delete(mapName);
        });
      });
    }
    maps.delete(mapName);
    maps.set(mapName, entry);
    if (maps.size > KEPT_MAPS) maps.delete(maps.keys().next().value!);
    return entry.canvas;
  };
})();
