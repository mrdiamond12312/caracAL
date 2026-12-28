import React, { useEffect, useRef } from 'react';

import { DIRECTION } from '@/const/live';
import { drawCharacter, drawSprite, spriteHeight, weaponPoses } from '@/utils/sprites';

export type TPortraitProps = {
  skin: string;
  cx: Record<string, string>;
  isDead?: boolean;
  /** thick neon-yellow outline that follows the sprite's shape */
  isOutlined?: boolean;
  /** thin black edge painted into the canvas: a CSS filter would be redrawn on every frame of the map */
  isEdged?: boolean;
  /** display size, the pixels stay crisp at any of them */
  className?: string;
};

const SIZE = 28;
// leaves room above the head for hats
const TOP_MARGIN = 6;
// an edged portrait is drawn at 2x, so its edge is half a sprite pixel
const EDGE_RES = 2;
const EDGES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** The character's head and shoulders in their cosmetics, facing right */
export const Portrait: React.FC<TPortraitProps> = ({
  skin,
  cx,
  isDead,
  isOutlined,
  isEdged,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const res = isEdged ? EDGE_RES : 1;

  useEffect(() => {
    // cosmetic sheets load one by one, so repaint until the last one lands
    const paint = () => {
      // the repaint timer can outlive the canvas by a tick
      const ctx = canvasRef.current?.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(res, 0, 0, res, 0, 0);
      ctx.imageSmoothingEnabled = !isEdged;
      ctx.clearRect(0, 0, SIZE, SIZE);
      const feet = spriteHeight(skin) + TOP_MARGIN;
      drawCharacter(ctx, { skin, cx }, 1, DIRECTION.right, SIZE / 2, feet);
      if (!isEdged) return;
      ctx.save();
      ctx.globalCompositeOperation = 'destination-over';
      ctx.shadowColor = '#000';
      for (const [x, y] of EDGES) {
        ctx.shadowOffsetX = x;
        ctx.shadowOffsetY = y;
        ctx.drawImage(ctx.canvas, 0, 0, SIZE, SIZE);
      }
      ctx.restore();
    };
    paint();
    const timer = setInterval(paint, 500);
    return () => clearInterval(timer);
  }, [skin, JSON.stringify(cx), isEdged]);

  return (
    <canvas
      ref={canvasRef}
      width={SIZE * res}
      height={SIZE * res}
      style={
        isOutlined
          ? {
              // stacked 2px shadows draw a hard edge, the blurred ones the neon
              filter:
                'drop-shadow(2px 0 0 #f6ff00) drop-shadow(-2px 0 0 #f6ff00) drop-shadow(0 2px 0 #f6ff00) drop-shadow(0 -2px 0 #f6ff00) drop-shadow(0 0 5px #f6ff00)',
            }
          : undefined
      }
      className={`${className} [image-rendering:pixelated] transition-[width,height] ${
        isDead ? 'grayscale opacity-60' : ''
      }`}
    />
  );
};

export type TMonsterPortraitProps = {
  mtype: string;
  className?: string;
};

/** A monster's standing frame, facing right, fitted into its box */
export const MonsterPortrait: React.FC<TMonsterPortraitProps> = ({ mtype, className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const skin = G.monsters[mtype]?.skin || mtype;
    const paint = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const height = spriteHeight(skin);
      if (!height) return;
      // square canvas as big as the frame, so tall bosses and tiny goos both fit
      canvas.width = canvas.height = Math.max(height, 24);
      const ctx = canvas.getContext('2d')!;
      drawSprite(ctx, skin, 1, DIRECTION.right, canvas.width / 2, canvas.height);
    };
    paint();
    const timer = setInterval(paint, 500);
    return () => clearInterval(timer);
  }, [mtype]);

  return (
    <canvas ref={canvasRef} className={`${className} object-contain [image-rendering:pixelated]`} />
  );
};

export type TCharacterDollProps = {
  beat: Pick<API.TBeat, 'skin' | 'cx' | 'slots' | 'rip'>;
  className?: string;
};

// world px around the feet: room for tall hats and weapons held out
const DOLL_W = 72;
const DOLL_H = 72;
const DOLL_FEET = 58;
// drawn at the client's 2x, so weapon glows keep their detail
const DOLL_RES = 2;

/** The whole character in its gear, posed so its weapons show, like a paper doll beside the equipment */
export const CharacterDoll: React.FC<TCharacterDollProps> = ({ beat, className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const latest = useRef(beat);
  latest.current = beat;

  useEffect(() => {
    // sheets load one by one and some hats animate, so keep repainting
    const paint = () => {
      const ctx = canvasRef.current?.getContext('2d');
      if (!ctx) return;
      const { skin, cx, slots } = latest.current;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, DOLL_W * DOLL_RES, DOLL_H * DOLL_RES);
      ctx.imageSmoothingEnabled = false;
      ctx.setTransform(DOLL_RES, 0, 0, DOLL_RES, 0, 0);
      const { isSideways } = weaponPoses(slots).mainhand;
      const direction = isSideways ? DIRECTION.right : DIRECTION.down;
      drawCharacter(ctx, { skin, cx, slots, isPosed: true }, 1, direction, DOLL_W / 2, DOLL_FEET);
    };
    paint();
    const timer = setInterval(paint, 250);
    return () => clearInterval(timer);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={DOLL_W * DOLL_RES}
      height={DOLL_H * DOLL_RES}
      className={`${className} [image-rendering:pixelated] ${beat.rip ? 'grayscale opacity-60' : ''}`}
    />
  );
};
