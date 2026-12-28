import React from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { resolveClassColor } from '@/lib/ecu/lib/colors';
import { humanize } from '@/utils/numbers';

import { MonsterPortrait, Portrait } from '../../Portrait';
import { ANIMATION, AXIS, HOUR, timeTick } from '../../StatsPanel/helpers/history';
import {
  efficiency,
  killers,
  killsByMob,
  lootOf,
  luckOf,
  partyKills,
  tanking,
  type TEfficiency,
} from './efficiency';
import { Card, CauseBadge, COLUMN, HALVES, IN, IN_COLUMN, Key, percent, Tile } from './parts';

export type TEfficiencyViewProps = {
  kills: API.TKillRow[];
  trades: API.TTradeRow[];
  deaths: API.TDeathRow[];
  samples: API.THistorySample[];
  feedRef: React.MutableRefObject<API.TLiveFeed>;
  /** the time axis of the gold tab */
  axis: {
    start: number;
    end: number;
    ticks: number[];
    bucketMs: number;
    rangeMs: number;
    until: number;
  };
};

const LUCK = 'rgb(var(--ledger-luck))';

/** 1.6 as +60% */
const bonus = (multiplier?: number) =>
  multiplier === undefined
    ? '—'
    : `${multiplier < 1 ? '' : '+'}${Math.round((multiplier - 1) * 100)}%`;

const monsterName = (mtype: string) => G.monsters[mtype]?.name ?? mtype;

type TRowProps = {
  icon?: React.ReactNode;
  name: string;
  color?: string;
  /** 0 to 1 */
  share: number;
  tone: 'in' | 'out';
  value: string;
  note: string;
};

const Row: React.FC<TRowProps> = ({ icon, name, color, share, tone, value, note }) => (
  <div className="grid grid-cols-[32px_8rem_1fr_3.5rem_4.5rem] items-center gap-2 h-8 text-caption">
    <span className="flex items-center justify-center w-8 h-8">{icon}</span>
    <span className="truncate text-neutral-200" style={{ color }}>
      {name}
    </span>
    <span className="ledger-meter">
      <span className={`ledger-meter__fill is-${tone}`} style={{ width: `${100 * share}%` }} />
    </span>
    <span className="text-right text-neutral-100">{value}</span>
    <span className="text-right text-neutral-400">{note}</span>
  </div>
);

const Empty: React.FC = () => (
  <div className="italic text-caption text-neutral-500">nothing yet</div>
);

type TEfficiencyTooltipProps = {
  flows: TEfficiency[];
  bucketMs: number;
  // filled in by recharts
  active?: boolean;
  label?: number;
};

const EfficiencyTooltip: React.FC<TEfficiencyTooltipProps> = ({
  flows,
  bucketMs,
  active,
  label,
}) => {
  const flow = flows.find(({ at }) => at + bucketMs / 2 === label);
  if (!active || !flow) return null;
  return (
    <div className="recharts-default-tooltip px-3 py-1.5 bg-hud-ink/95 text-caption">
      <div className="text-neutral-400">
        {new Date(flow.at).toLocaleString([], {
          hour12: false,
          weekday: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })}
      </div>
      <div className={IN}>Kills {humanize(flow.kills)}</div>
      <div className="text-hud-accent">Gold bonus {bonus(flow.goldm)}</div>
      <div style={{ color: LUCK }}>Luck {bonus(flow.luck)}</div>
    </div>
  );
};

/** How well the team farms: what the chests and drops were multiplied by, what it kills, who takes the hits */
export const EfficiencyView: React.FC<TEfficiencyViewProps> = ({
  kills: allKills,
  trades,
  deaths,
  samples,
  feedRef,
  axis: { start, end, ticks, bucketMs, rangeMs, until },
}) => {
  const kills = partyKills(allKills);
  const mobs = killsByMob(kills);
  const killed = mobs.reduce((sum, mob) => sum + mob.kills, 0);
  // the ledger can be younger than the range
  const hours = Math.max(0.25, (until - Math.min(...kills.map(({ at }) => at))) / HOUR);
  const loot = lootOf(trades);
  const luck = luckOf(kills);

  const flows = efficiency(kills, trades, bucketMs);
  // the lines have their points in the middle of the columns
  const points = flows.map((flow) => ({ ...flow, at: flow.at + bucketMs / 2 }));
  const maxKills = Math.max(1, ...flows.map((flow) => flow.kills));
  const rates = flows.flatMap(({ luck: drops, goldm }) => [drops ?? [], goldm ?? []].flat());
  const low = Math.min(1, ...rates);
  const high = Math.max(1.1, ...rates);

  const tanks = tanking(samples);
  const taken = tanks.reduce((sum, tank) => sum + tank.taken, 0);
  const healers = tanks.filter(({ healed }) => healed >= 1).sort((a, b) => b.healed - a.healed);
  const healing = healers.reduce((sum, healer) => sum + healer.healed, 0);
  const lastChars: API.THistorySample['chars'] = Object.assign(
    {},
    ...samples.map((sample) => sample.chars),
  );

  const characterRow = (
    who: string,
    value: number,
    tone: 'in' | 'out',
    most: number,
    total: number,
  ) => {
    const beat = feedRef.current.beats[who];
    return (
      <Row
        key={who}
        icon={beat && <Portrait skin={beat.skin} cx={beat.cx} className="w-8 h-8" />}
        name={who}
        color={resolveClassColor(lastChars[who]?.ctype)}
        share={most ? value / most : 0}
        tone={tone}
        value={`${humanize(Math.round(value))}/s`}
        note={percent(value, total)}
      />
    );
  };

  const foes = killers(deaths);
  const tomes = deaths.filter(({ tome }) => tome).length;
  const inTime = deaths.filter(({ cause }) => cause === 'harakiri').length;
  const tooLate = deaths.filter(({ cause, harakiri }) => harakiri && cause !== 'harakiri').length;

  return (
    <>
      <div className={`ledger-tiles ${HALVES} gap-y-5`}>
        <div className="grid grid-cols-2 gap-2">
          <Tile
            title="Gold bonus"
            tone="gold"
            value={bonus(loot.goldm)}
            note={`${humanize(loot.bonus)} of ${humanize(loot.gold)} looted`}
          />
          <Tile title="Luck" tone="in" value={bonus(luck)} note="average over all drops" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Tile
            title="Kills"
            tone="in"
            value={humanize(killed)}
            note={`${humanize(killed ? killed / hours : 0)}/h`}
          />
          <Tile
            title="Deaths"
            tone="out"
            value={String(deaths.length)}
            note={`${tomes} tomes · ${humanize(
              deaths.reduce((sum, { lostXp }) => sum + lostXp, 0),
            )} xp lost`}
          />
        </div>
      </div>

      <Card
        title="Farming"
        aside={
          <span className="flex flex-wrap gap-x-3">
            <Key mark="■" className={IN} text="kills" />
            <Key mark="━" className="text-hud-accent" text="gold bonus" />
            <Key mark="━" className="text-[rgb(var(--ledger-luck))]" text="luck" />
          </span>
        }
      >
        {!flows.length ? (
          <Empty />
        ) : (
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={points} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="rgb(255 255 255 / 0.08)" vertical={false} />
                <XAxis
                  dataKey="at"
                  type="number"
                  domain={[start, end]}
                  ticks={ticks}
                  tickFormatter={timeTick(rangeMs)}
                  {...AXIS}
                />
                {/* two lanes over one time axis, as on the gold tab */}
                <YAxis
                  tickFormatter={humanize}
                  width={52}
                  domain={[0, maxKills * 2]}
                  ticks={[0, maxKills]}
                  {...AXIS}
                />
                <YAxis
                  yAxisId="bonus"
                  orientation="right"
                  tickFormatter={bonus}
                  width={52}
                  domain={[low - (high - low) * 1.3, high]}
                  ticks={[low, high]}
                  {...AXIS}
                />
                <Tooltip content={<EfficiencyTooltip flows={flows} bucketMs={bucketMs} />} />
                {flows
                  .filter((flow) => flow.kills > 0)
                  .map((flow) => (
                    <ReferenceArea
                      key={`${rangeMs}:${flow.at}`}
                      x1={flow.at}
                      x2={flow.at + bucketMs}
                      y1={0}
                      y2={flow.kills}
                      ifOverflow="hidden"
                      shape={IN_COLUMN}
                    />
                  ))}
                <ReferenceLine y={0} stroke="rgb(255 255 255 / 0.35)" />
                {(['goldm', 'luck'] as const).map((key) => (
                  <Area
                    key={key}
                    yAxisId="bonus"
                    dataKey={key}
                    type="monotone"
                    stroke={key === 'luck' ? LUCK : 'rgb(var(--hud-accent))'}
                    strokeWidth={2}
                    fill="none"
                    connectNulls
                    {...ANIMATION}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      <div className={`${HALVES} gap-y-2`}>
        <div className={COLUMN}>
          <Card
            title="Hunted"
            aside={<span className="text-caption text-neutral-400">kills · luck</span>}
          >
            {mobs.map(({ mob, kills: times, luck: drops }) => (
              <Row
                key={mob}
                icon={<MonsterPortrait mtype={mob} className="max-w-8 max-h-8" />}
                name={monsterName(mob)}
                share={times / mobs[0].kills}
                tone="in"
                value={humanize(times)}
                note={bonus(drops)}
              />
            ))}
            {!mobs.length && <Empty />}
          </Card>
          <Card
            title="Killed by"
            aside={
              inTime + tooLate > 0 && (
                <span className="text-caption text-neutral-400">
                  harakiri: {inTime} in time, {tooLate} too late
                </span>
              )
            }
          >
            {foes.map(({ cause, by, times }) => (
              <Row
                key={`${cause}:${by}`}
                icon={
                  cause === 'mob' && by ? (
                    <MonsterPortrait mtype={by} className="max-w-8 max-h-8" />
                  ) : (
                    <CauseBadge cause={cause} size={24} />
                  )
                }
                name={by ? monsterName(by) : cause === 'harakiri' ? 'Harakiri' : 'Unknown'}
                share={times / foes[0].times}
                tone="out"
                value={`×${times}`}
                note={percent(times, deaths.length)}
              />
            ))}
            {!foes.length && <Empty />}
          </Card>
        </div>
        <div className={COLUMN}>
          <Card title="Tanking">
            {tanks.map((tank) => characterRow(tank.who, tank.taken, 'out', tanks[0].taken, taken))}
            {!tanks.length && <Empty />}
          </Card>
          {healers.length > 0 && (
            <Card title="Healing">
              {healers.map((healer) =>
                characterRow(healer.who, healer.healed, 'in', healers[0].healed, healing),
              )}
            </Card>
          )}
        </div>
      </div>
    </>
  );
};
