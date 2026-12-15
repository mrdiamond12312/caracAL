import { DIRECTION } from '@/const/live';
import { drawSprite } from '@/utils/sprites';

type TChest = { id: string; x: number; y: number; chest: string };
type TOpening = TChest & { frame: number; alpha: number; stepAt: number };

/**
 * Dropped chests, game.js add_chest: a v_animation sheet (frames stacked as rows), anchor at the
 * bottom centre 1px above the drop. One that leaves the beat's list was opened, so it plays
 * update_sprite's opening: a frame every 30ms (cave chests 140ms) to frame 3, fading 0.1 a step,
 * gone under half alpha.
 */
export const createChests = () => {
  let shown = new Map<string, TChest>();
  let opening: TOpening[] = [];
  let shownMap = '';

  const draw = (ctx: CanvasRenderingContext2D, map: string, chests: TChest[] = [], now = Date.now()) => {
    // a map change empties the list without anything being opened
    if (map !== shownMap) (shownMap = map), (shown = new Map()), (opening = []);
    const current = new Map(chests.map((chest) => [chest.id, chest]));
    for (const [id, chest] of shown)
      if (!current.has(id)) opening.push({ ...chest, frame: 1, alpha: 0.8, stepAt: now });
    shown = current;

    for (const chest of current.values())
      drawSprite(ctx, chest.chest, 0, DIRECTION.down, Math.round(chest.x), Math.round(chest.y) - 1);

    opening = opening.filter((chest) => {
      const frameMs = chest.chest === 'cavechest' ? 140 : 30;
      while (now - chest.stepAt > frameMs && chest.alpha >= 0.5) {
        chest.stepAt += frameMs;
        if (chest.frame !== 3) chest.frame++;
        chest.alpha -= 0.1;
      }
      if (chest.alpha < 0.5) return false;
      ctx.globalAlpha = chest.alpha;
      drawSprite(ctx, chest.chest, 0, chest.frame as DIRECTION, Math.round(chest.x), Math.round(chest.y) - 1);
      ctx.globalAlpha = 1;
      return true;
    });
  };

  return { draw };
};
