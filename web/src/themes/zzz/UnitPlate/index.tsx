import React from 'react';

import { useBarSlide } from '@/lib/ecu/themes/cow-retro/hooks/useBarSlide';

type TPlateBarProps = {
  kind: 'hp' | 'mp' | 'monster';
  value: number;
  max: number;
  /** drawn over the bar, right-aligned */
  label?: React.ReactNode;
};

/** The fill snaps; only a sliver as wide as the loss or gain moves, so every bar can have one */
const PlateBar: React.FC<TPlateBarProps> = ({ kind, value, max, label }) => {
  const { ratio, from, startedAt } = useBarSlide(value, max);
  return (
    <div className={`plate-bar is-${kind}`}>
      <div className="plate-bar__fill" style={{ transform: `scaleX(${ratio.toFixed(3)})` }} />
      {from !== ratio && (
        <div
          // a new element starts the animation over
          key={startedAt}
          className={`plate-bar__slide is-${from > ratio ? 'loss' : 'gain'}`}
          style={{
            left: `${Math.min(from, ratio) * 100}%`,
            width: `${Math.abs(from - ratio) * 100}%`,
          }}
        />
      )}
      {label && <div className="plate-bar__label">{label}</div>}
    </div>
  );
};

export type TUnitPlateProps = {
  /** `focused` is the selected character: wider, with a foot */
  size: 'focused' | 'idle' | 'compact' | 'boss';
  /** left out while nothing is known about it, pendingText then takes the bars' place */
  unit?: { hp: number; max_hp: number; mp?: number; max_mp?: number };
  pendingText?: string;
  isMonster?: boolean;
  /** plays once, when it is first set: selected or logged in, or dropped out */
  impact?: 'land' | 'knock-out';
  /** the name row over the plate */
  title: React.ReactNode;
  /** a portrait; taller than its slot, the head sticks out over the plate */
  face: React.ReactNode;
  /** CSS colour behind the face */
  faceColor?: string;
  /** the fill of a thin bar under the face, which gets shorter for it */
  faceBar?: React.ReactNode;
  hpLabel?: React.ReactNode;
  /** on black under the left of the plate */
  foot?: React.ReactNode;
  /** under the plate, beside the foot */
  under?: React.ReactNode;
};

/** Zenless Zone Zero's vital bar, after enhance-comm-ui's Cow Retro: face, HP and MP on slanted black */
export const UnitPlate: React.FC<TUnitPlateProps> = ({
  size,
  unit,
  pendingText,
  isMonster,
  impact,
  title,
  face,
  faceColor = '#5b5e66',
  faceBar,
  hpLabel,
  foot,
  under,
}) => (
  <div
    className={`unit-plate is-${size} ${unit && !unit.max_mp ? 'has-no-mp' : ''} ${
      impact ? `has-${impact}` : ''
    }`}
  >
    <div className="unit-plate__title">{title}</div>
    <div className="unit-plate__plate">
      <div
        className={`unit-plate__face ${faceBar ? 'has-bar' : ''}`}
        style={{ background: `linear-gradient(160deg, ${faceColor}, #23262c 75%)` }}
      >
        <div className="unit-plate__portrait">{face}</div>
        {faceBar && <div className="unit-plate__face-bar">{faceBar}</div>}
      </div>
      <div className="unit-plate__bars">
        {!unit && <div className="unit-plate__pending">{pendingText}</div>}
        {unit && (
          <PlateBar
            kind={isMonster ? 'monster' : 'hp'}
            value={unit.hp}
            max={unit.max_hp}
            label={hpLabel}
          />
        )}
        {unit?.max_mp ? <PlateBar kind="mp" value={unit.mp ?? 0} max={unit.max_mp} /> : null}
      </div>
      {(foot || under) && (
        <div className="unit-plate__under">
          {foot && <div className="unit-plate__foot">{foot}</div>}
          {under}
        </div>
      )}
    </div>
  </div>
);
