import React, { useRef } from 'react';

export type TStaggerBarProps = {
  value: number;
  max: number;
  color: string;
  /** height utility, e.g. h-4 */
  className?: string;
  /** px cut from the right end at the top and at the bottom; stack bars by chaining them */
  cutTop?: number;
  cutBottom?: number;
  /** px pinched off the left end's top and bottom */
  taperTop?: number;
  taperBottom?: number;
  /** Deadlock-style ticks splitting the bar, 0 for none */
  segments?: number;
  /** a band of light sliding along the bar, marks the selected character */
  shimmer?: boolean;
  /** thick neon-yellow frame, marks the selected character */
  isOutlined?: boolean;
  /** CSS colour of a glow around the filled part */
  glow?: string;
  /** drawn over the bar, right-aligned */
  label?: React.ReactNode;
};

const FAST = '50ms';
const SLOW = '600ms';

const ratio = (value: number, max: number) =>
  max > 0 ? Math.max(0, Math.min(100, (100 * value) / max)) : 0;

/**
 * Right end cut from cutTop to cutBottom; the left end pinched by taperTop and taperBottom,
 * so the bar narrows toward the portrait like a wedge seen in perspective
 */
const frameMask = (cutTop: number, cutBottom: number, taperTop: number, taperBottom: number) =>
  `polygon(0 ${taperTop}px, calc(100% - ${cutTop}px) 0, calc(100% - ${cutBottom}px) 100%, 0 calc(100% - ${taperBottom}px))`;

/** The fill's leading edge keeps the frame's slope */
const fillMask = (lean: number) => `polygon(0 0, 100% 0, calc(100% - ${lean}px) 100%, 0 100%)`;

/**
 * A bar with a twin that trails it, as in the bwi fork:
 * a drop snaps the bar and drains a white twin, a gain snaps a faded twin and fills the bar.
 */
export const StaggerBar: React.FC<TStaggerBarProps> = ({
  value,
  max,
  color,
  className = '',
  cutTop = 0,
  taperTop = 0,
  taperBottom = 0,
  cutBottom = 6,
  segments = 0,
  glow,
  isOutlined,
  shimmer,
  label,
}) => {
  // the direction holds until the value changes again, beats repeat the same value 20 times a second
  const last = useRef({ value, rising: false });
  if (value !== last.current.value) last.current = { value, rising: value > last.current.value };
  const { rising } = last.current;
  const lean = cutBottom - cutTop;
  // the fill runs to the frame's top-right corner when full
  const percent = ratio(value, max);
  const width = `calc(${percent / 100} * (100% - ${cutTop}px))`;

  return (
    <div
      className={`stagger-bar relative ${className}`}
      style={isOutlined ? { filter: 'drop-shadow(0 0 3px #f6ff00)' } : undefined}
    >
      {/* clip-path drops CSS borders, so the border is the same shape drawn behind */}
      <div
        className={`absolute inset-0 ${isOutlined ? 'bg-[#f6ff00]' : 'bg-black'}`}
        style={{ clipPath: frameMask(cutTop, cutBottom, taperTop, taperBottom) }}
      />
      <div
        className={`absolute bg-hud-ink/85 ${isOutlined ? 'inset-[3px]' : 'inset-[2px]'}`}
        style={{ clipPath: frameMask(cutTop, cutBottom, taperTop, taperBottom) }}
      >
        <div
          className={`absolute inset-y-0 left-0 ease-out transition-[width] ${
            rising ? `${color} opacity-50` : 'bg-white/85'
          }`}
          style={{ width, clipPath: fillMask(lean), transitionDuration: rising ? FAST : SLOW }}
        />
        {/* the glow sits on a wrapper, clip-path would cut it off the fill itself */}
        <div
          className="absolute inset-0"
          style={{ filter: glow ? `drop-shadow(0 0 3px ${glow})` : undefined }}
        >
          <div
            className={`absolute inset-y-0 left-0 ease-out transition-[width] ${color}`}
            style={{
              width,
              clipPath: fillMask(lean),
              transitionDuration: rising ? SLOW : FAST,
            }}
          />
        </div>
        {shimmer && (
          <div className="absolute inset-0 bg-sweep bg-[length:200%_100%] animate-sweep" />
        )}
        {segments > 1 && (
          <div
            className="absolute inset-0 -skew-x-[25deg]"
            style={{
              backgroundImage:
                'linear-gradient(90deg, transparent calc(100% - 2px), rgb(var(--hud-ink)) 0)',
              backgroundSize: `${100 / segments}% 100%`,
            }}
          />
        )}
      </div>
      {label !== undefined && (
        <div
          className="absolute inset-y-0 left-0 flex items-center justify-end font-bold leading-none text-white [text-shadow:0_0_2px_rgb(var(--hud-ink)),0_1px_1px_rgb(var(--hud-ink))]"
          style={{ right: cutBottom + 4 }}
        >
          {label}
        </div>
      )}
    </div>
  );
};
