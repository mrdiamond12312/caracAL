import { Crosshair } from '@phosphor-icons/react';
import React, { useRef } from 'react';

import { EffectsRow } from '@/components/EffectsRow';
import { Emblem } from '@/components/Emblem';
import { isBoss, MAP_SCALE } from '@/const/live';
import { resolveClassColor } from '@/lib/ecu/lib/colors';
import { formatTime, getPercent } from '@/lib/ecu/lib/format';
import { useThemeParts } from '@/themes';
import { brighten } from '@/utils/colors';
import { humanize } from '@/utils/numbers';

export type TBossBarsProps = {
  entities: API.TEntity[];
  /** our characters on this map: their name tags share the bars' layer, so both stack by y */
  own: { name: string; ctype: string }[];
};

// ECU's TTK window
const TTK_WINDOW_MS = 10_000;

/** Seconds until it dies at the pace its hp fell over the last 10s, undefined while it does not */
const useTtk = (hp: number) => {
  const samples = useRef<{ at: number; hp: number }[]>([]);
  const now = Date.now();
  samples.current = [
    ...samples.current.filter((sample) => now - sample.at < TTK_WINDOW_MS),
    { at: now, hp },
  ];
  const [first] = samples.current;
  const lost = first.hp - hp;
  return lost > 0 ? (hp * (now - first.at)) / lost / 1000 : undefined;
};

type TBossBarProps = {
  entity: API.TEntity;
  /** the class of whom it is after, for the colour */
  targetClass?: string;
};

const BossBar: React.FC<TBossBarProps> = ({ entity, targetClass }) => {
  const ttk = useTtk(entity.hp);
  const { BossVitals, bossClassName } = useThemeParts();
  const hpLabel = `${humanize(entity.hp)}/${humanize(entity.max_hp)}`;
  const title = (
    <div className="flex items-center gap-1.5 px-1 font-title small-caps text-sm text-neutral-100 [-webkit-text-stroke:3px_rgb(var(--hud-ink))] [paint-order:stroke_fill]">
      <Emblem of="boss" />
      <span className="shrink-0 text-hud-hp">Lv {entity.level ?? 1}</span>
      <span className="truncate-outlined">{G.monsters[entity.mtype!].name}</span>
      <span className="ml-auto shrink-0">
        {ttk !== undefined && <span className="text-neutral-300">{formatTime(ttk)} · </span>}
        {getPercent(entity.hp / entity.max_hp, 1)}
      </span>
    </div>
  );
  return (
    // the map shows and moves it, with the boss it finds by this id
    <div data-id={entity.id} className="absolute left-0 top-0 invisible pb-1 will-change-transform">
      <div className={bossClassName}>
        <BossVitals entity={entity} title={title} hpLabel={hpLabel} />
        <div className="flex items-start gap-2 mt-1.5 px-1">
          {/* w-0: many effects wrap instead of widening the bar */}
          <div className="flex-1 w-0">
            <EffectsRow id={entity.id} conditions={entity.s} isMonster />
          </div>
          {entity.target && (
            <span
              className="shrink-0 flex items-center gap-1 font-title small-caps text-sm [-webkit-text-stroke:3px_rgb(var(--hud-ink))] [paint-order:stroke_fill]"
              style={{ color: resolveClassColor(targetClass, '#f4f4f4') }}
            >
              <Crosshair weight="bold" size={14} />
              {`→ ${entity.target}`}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

// the class colours are too dark for the tag's dark text, merchant and ranger most of all
const TAG_MIN_LUMA = 160;

/** The nearby list's slanted level tag, around a name: no combat text looks like it */
const NameTag: React.FC<TBossBarsProps['own'][number]> = ({ name, ctype }) => (
  <div
    data-id={name}
    data-tag
    className="absolute left-0 top-0 invisible will-change-transform font-title leading-none whitespace-nowrap text-hud-ink"
    style={{ fontSize: 8 * MAP_SCALE }}
  >
    <div
      className="name-tag -skew-x-[11deg]"
      style={{
        padding: `${MAP_SCALE}px ${3 * MAP_SCALE}px`,
        background: brighten(resolveClassColor(ctype), TAG_MIN_LUMA),
        boxShadow: `0 0 0 ${MAP_SCALE}px rgb(var(--hud-ink))`,
      }}
    >
      <div className="name-tag__text skew-x-[11deg]">{name}</div>
    </div>
  </div>
);

/** Vitals, buffs and debuffs over the bosses' heads; only to look at, the nearby list has the cards */
export const BossBars = React.forwardRef<HTMLDivElement, TBossBarsProps>(
  ({ entities, own }, ref) => (
    <div
      ref={ref}
      className="fixed inset-0 overflow-hidden pointer-events-none [&_*]:!pointer-events-none"
    >
      {entities
        .filter((entity) => isBoss(entity.mtype) && !entity.rip)
        .map((entity) => (
          <BossBar
            key={entity.id}
            entity={entity}
            targetClass={
              own.find(({ name }) => name === entity.target)?.ctype ??
              entities.find(({ id }) => id === entity.target)?.ctype
            }
          />
        ))}
      {own.map((character) => (
        <NameTag key={character.name} {...character} />
      ))}
    </div>
  ),
);
