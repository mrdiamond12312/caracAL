import React from 'react';

import { EffectsRow } from '@/components/EffectsRow';
import { CardLines, HoverCard, TCardLine } from '@/components/HoverCard';
import { ACTIVE_COLOR, CC_LIMIT, isBoss } from '@/const/live';
import { TPoint } from '@/hooks/useHover';
import { resolveClassColor } from '@/lib/ecu/lib/colors';
import { PROP_LINES } from '@/utils/itemInfo';
import { unitLines } from '@/utils/unitInfo';

export type TUnitCardProps = {
  at: TPoint;
  name: string;
  /** a nearby unit, or one of our characters by its beat */
  unit: API.TEntity | API.TBeat;
};

const pool = (value: number, max: number) => `${value.toLocaleString()} / ${max.toLocaleString()}`;

const AFK_LABELS: Record<string, string> = { true: 'AFK', code: 'Code', bot: 'Bot' };

/** A character's or monster's vitals, stats, buffs and debuffs, beside the cursor */
export const UnitCard: React.FC<TUnitCardProps> = ({ at, name, unit }) => {
  const mtype = 'mtype' in unit ? unit.mtype : undefined;
  const afk = 'afk' in unit ? unit.afk : undefined;
  const def = mtype ? G.monsters[mtype] : undefined;
  // monsters: the feed only sends what differs from the game's data
  const stats = def ? { ...def, ...unit } : unit;
  const emblem = isBoss(mtype) ? 'boss' : unit.ctype;
  const lines: TCardLine[] = [
    { label: 'Level', value: unit.level ?? 1 },
    ...(unit.ctype ? [{ label: 'Class', value: unit.ctype }] : []),
    ...(afk === undefined
      ? []
      : [
          {
            label: 'Status',
            color: afk === false ? ACTIVE_COLOR : undefined,
            value: afk === false ? 'Active' : AFK_LABELS[String(afk)] ?? 'AFK',
          },
        ]),
    { label: PROP_LINES.hp[0], color: PROP_LINES.hp[1], value: pool(unit.hp, unit.max_hp) },
    ...(unit.max_mp
      ? [
          {
            label: PROP_LINES.mp[0],
            color: PROP_LINES.mp[1],
            value: pool(unit.mp ?? 0, unit.max_mp),
          },
        ]
      : []),
    ...('cc' in unit ? [{ label: 'Call Cost', value: pool(Math.round(unit.cc), CC_LIMIT) }] : []),
    ...unitLines(stats),
    ...(def?.damage_type ? [{ label: 'Damage Type', value: def.damage_type }] : []),
    ...(mtype && unit.target ? [{ label: 'Target', value: unit.target }] : []),
  ];
  return (
    <HoverCard
      at={at}
      title={<span style={{ color: unit.ctype && resolveClassColor(unit.ctype) }}>{name}</span>}
    >
      {emblem && (
        <img
          src={`/emblems/${emblem}.webp`}
          alt=""
          className="absolute -z-10 max-w-none w-56 h-56 -top-6 -right-10"
        />
      )}
      <CardLines lines={lines} />
      <EffectsRow id={name} conditions={unit.s} isMonster={!!mtype} isDetailed className="mt-2" />
    </HoverCard>
  );
};
