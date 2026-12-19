import {
  Coins,
  Crosshair,
  FirstAidKit,
  Knife,
  MagicWand,
  PushPin,
  Question,
  ShieldStar,
  Skull,
  Sword,
} from '@phosphor-icons/react';
import React from 'react';

import { StaggerBar } from '@/components/StaggerBar';
import { resolveClassColor } from '@/lib/ecu/lib/colors';

import { EquipmentGrid } from '../ItemGrid';
import { Portrait } from '../Portrait';

export type TCharacterHudProps = {
  name: string;
  beat: API.TBeat;
  /** the server it is on, e.g. USIII */
  realm?: string;
  isFocused: boolean;
  isPinned: boolean;
  /** equipment beside the bars, to watch it during fights */
  showGear?: boolean;
  onSelect: (name: string) => void;
};

export const CLASS_ICON: Record<string, React.ElementType> = {
  warrior: Sword,
  mage: MagicWand,
  priest: FirstAidKit,
  paladin: ShieldStar,
  ranger: Crosshair,
  rogue: Knife,
  merchant: Coins,
};

const HP_CUT = 6;
// HP's top edge pinches this much at the portrait end
const HP_TAPER = 8;
const BAR_WIDTH = { focused: 320, idle: 256 };
const MP_CUT = 5;

/** A roster character with no beat yet: its name while caracAL logs it in */
export const PendingHud: React.FC<{ name: string; connected: boolean }> = ({ name, connected }) => (
  <div className="flex items-center gap-2 pl-6 h-8 font-title small-caps text-base text-neutral-500 [-webkit-text-stroke:3px_rgb(var(--hud-ink))] [paint-order:stroke_fill]">
    <Question weight="bold" size={14} className="shrink-0" />
    <span>{name}</span>
    <span className="text-neutral-600">{connected ? 'connecting…' : 'logging in…'}</span>
  </div>
);

/** Zenless-style status card: portrait left, class + level above one HP/MP trapezium */
export const CharacterHud: React.FC<TCharacterHudProps> = ({
  name,
  beat,
  realm,
  isFocused,
  isPinned,
  showGear,
  onSelect,
}) => {
  const ClassIcon = CLASS_ICON[beat.ctype] ?? Question;
  const classColor = resolveClassColor(beat.ctype);
  return (
    <button
      type="button"
      onClick={() => onSelect(name)}
      className={`pointer-events-auto flex items-center text-left transition-opacity ${
        isFocused ? '' : 'opacity-80 hover:opacity-100'
      }`}
    >
      {/* the bars' longest width is reserved, so the gear column lines up across cards */}
      <div className={`flex items-end ${showGear ? 'w-[392px]' : ''}`}>
        <Portrait
          skin={beat.skin}
          cx={beat.cx}
          isDead={beat.rip}
          isOutlined={isFocused}
          className="w-[84px] h-[84px]"
        />
        <div
          className={`-ml-3 flex flex-col gap-1 pb-2 -rotate-2 origin-left transition-[width] duration-300 ${
            isFocused ? 'w-80' : 'w-64'
          }`}
        >
          <div
            // the taper adds its own slope to the column's tilt, the text follows the bar's top edge
            style={{
              transform: `rotate(-${
                (Math.atan2(HP_TAPER, isFocused ? BAR_WIDTH.focused : BAR_WIDTH.idle) * 180) /
                Math.PI
              }deg)`,
            }}
            className={`flex items-center gap-1.5 pl-3 -mb-0.5 origin-bottom-left transition-transform duration-300 font-title small-caps text-neutral-100 text-base [-webkit-text-stroke:3px_rgb(var(--hud-ink))] [paint-order:stroke_fill]`}
          >
            <ClassIcon weight="fill" className="shrink-0" color={classColor} size={16} />
            <span className="truncate" style={{ color: classColor }}>
              {name}
            </span>
            {isPinned && <PushPin weight="fill" size={14} className="shrink-0 text-hud-accent" />}
            <span className="ml-auto shrink-0 text-sm text-neutral-400">
              {realm && <span className="text-hud-accent">{realm} · </span>}
              {Math.round(beat.ping)}ms
            </span>
          </div>
          {/* Deadlock-style: the whole column leans as one piece */}
          <div className="relative text-sm">
            <StaggerBar
              value={beat.hp}
              max={beat.max_hp}
              color="bg-hud-hp-fill"
              glow="rgb(var(--hud-hp-glow))"
              className="h-5"
              cutBottom={HP_CUT}
              taperTop={HP_TAPER}
              segments={10}
              shimmer={isFocused}
              isOutlined={isFocused}
              label={
                beat.rip ? (
                  <Skull weight="fill" className="text-hud-hp" />
                ) : (
                  isFocused && `${beat.hp}/${beat.max_hp}`
                )
              }
            />
            {/* MP takes 65%, level and xp sit in the space it leaves under HP */}
            <div className="flex items-center gap-1.5 -mt-[2px]">
              <StaggerBar
                value={beat.mp}
                max={beat.max_mp}
                color="bg-hud-mp"
                className="h-4 w-[65%] shrink-0"
                cutBottom={MP_CUT}
                taperBottom={6}
                shimmer={isFocused}
                isOutlined={isFocused}
                label={isFocused && `${beat.mp}/${beat.max_mp}`}
              />
              <div className="flex items-baseline gap-1 min-w-0 font-title small-caps leading-none whitespace-nowrap [-webkit-text-stroke:3px_rgb(var(--hud-ink))] [paint-order:stroke_fill]">
                <span className="text-hud-accent">Lv {beat.level}</span>
                <span className="text-neutral-400">
                  {((100 * beat.xp) / beat.max_xp).toFixed(1)}%
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
      {showGear && (
        <div className="ml-2">
          <EquipmentGrid slots={beat.slots} isCompact />
        </div>
      )}
    </button>
  );
};
