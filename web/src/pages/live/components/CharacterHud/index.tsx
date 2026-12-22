import { PushPin } from '@phosphor-icons/react';
import React from 'react';

import { EffectsRow } from '@/components/EffectsRow';
import { Emblem } from '@/components/Emblem';
import { useHover } from '@/hooks/useHover';
import { resolveClassColor } from '@/lib/ecu/lib/colors';
import { useThemeParts } from '@/themes';

import { EquipmentGrid } from '../ItemGrid';
import { UnitCard } from '../UnitCard';

export type TCharacterHudProps = {
  name: string;
  beat: API.TBeat;
  /** the server it is on, e.g. USIII */
  realm?: string;
  isFocused: boolean;
  isPinned: boolean;
  /** equipment beside the bars, to watch it during fights */
  showGear?: boolean;
  /** off where the party shows its effects together */
  hasEffects: boolean;
  /** logged in a moment ago */
  isArriving?: boolean;
  onSelect: (name: string) => void;
};

/** Zenless-style status card: portrait left, class + level above one HP/MP trapezium */
export const CharacterHud: React.FC<TCharacterHudProps> = ({
  name,
  beat,
  realm,
  isFocused,
  isPinned,
  showGear,
  hasEffects,
  isArriving,
  onSelect,
}) => {
  const classColor = resolveClassColor(beat.ctype);
  const [hoverAt, hoverHandlers] = useHover();
  const { CharacterVitals, effectsClassName, idleClassName } = useThemeParts();
  const title = (
    <>
      <Emblem of={beat.ctype} />
      <span className="truncate-outlined" style={{ color: classColor }}>
        {name}
      </span>
      {isPinned && <PushPin weight="fill" size={14} className="shrink-0 text-hud-accent" />}
    </>
  );
  return (
    <button
      type="button"
      onClick={() => onSelect(name)}
      {...hoverHandlers}
      // will-change here and on the nearby rows: a card that changes redraws alone, not the column
      // only what a theme draws takes the mouse, not the empty box around it
      className={`pointer-events-none flex items-center text-left transition-opacity will-change-transform ${
        isFocused ? '' : idleClassName
      }`}
    >
      {/* the bars' longest width is reserved, so the gear column lines up across cards */}
      <div className={showGear ? 'w-[392px]' : ''}>
        <CharacterVitals
          beat={beat}
          realm={realm}
          isFocused={isFocused}
          isArriving={isArriving}
          title={title}
        />
        {hasEffects && <EffectsRow id={name} conditions={beat.s} className={effectsClassName} />}
      </div>
      {showGear && (
        <div className="ml-2 pointer-events-auto">
          <EquipmentGrid slots={beat.slots} isCompact />
        </div>
      )}
      {hoverAt && <UnitCard at={hoverAt} name={name} unit={beat} />}
    </button>
  );
};
