import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { useHistory } from '@/hooks/useHistory';
import { resolveClassColor } from '@/lib/ecu/lib/colors';
import { humanize, totalXp } from '@/utils/numbers';

import { coopShares } from './helpers/coop';
import { ANIMATION, AXIS, HOUR, RANGES, teamGold, timeTick } from './helpers/history';

export type TStatsPanelProps = {
  beats: Record<string, API.TBeat>;
  rollingDps: Record<string, number>;
  /** whose surroundings COOP reads */
  focus?: string;
};

enum CHART {
  gold = 'Gold',
  xp = 'XP',
  dps = 'DPS',
  pdps = 'PDPS',
  coop = 'COOP',
}

/** change per hour between the first and last point that have the value */
const perHour = (points: { at: number; value?: number }[]) => {
  const known = points.filter((point) => point.value !== undefined);
  if (known.length < 2) return 0;
  const first = known[0];
  const last = known[known.length - 1];
  return ((last.value! - first.value!) * HOUR) / Math.max(1, last.at - first.at);
};

const Legend: React.FC<{ items: [name: string, color: string, text: string][] }> = ({ items }) => (
  <div className="contents text-caption">
    {items.map(([name, color, text]) => (
      <span key={name}>
        <span style={{ color }}>{name}</span> <span className="text-neutral-300">{text}</span>
      </span>
    ))}
  </div>
);

type TBar = { name: string; color: string; value: number; text: string };

/** One row each, the first (highest) fills the width */
const Bars: React.FC<{ rows: TBar[] }> = ({ rows }) => (
  <div className="grid grid-cols-[auto_1fr_auto] items-center gap-x-2 gap-y-1.5 text-caption">
    {rows.map(({ name, color, value, text }) => (
      <React.Fragment key={name}>
        <span style={{ color }}>{name}</span>
        {/* the gold tracer's bar, each theme shapes it */}
        <div className="ledger-meter">
          {value > 0 && (
            <span
              className="ledger-meter__fill"
              style={{ width: `${(value / rows[0].value) * 100}%`, background: color }}
            />
          )}
        </div>
        <span className="text-right text-neutral-300">{text}</span>
      </React.Fragment>
    ))}
  </div>
);

/** PDPS right now: our characters, and the other players any of them sees */
const PdpsBars: React.FC<Pick<TStatsPanelProps, 'beats'>> = ({ beats }) => {
  // by name, so a player several of ours see counts once and our own beats win
  const players = new Map<string, { ctype?: string; pdps?: number }>();
  for (const beat of Object.values(beats)) {
    for (const entity of beat.entities) {
      if (entity.ctype && !entity.npc && entity.pdps) players.set(entity.name ?? entity.id, entity);
    }
  }
  for (const [name, beat] of Object.entries(beats)) players.set(name, beat);
  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2">
      <Bars
        rows={[...players]
          .map(([name, { ctype, pdps = 0 }]) => ({
            name,
            color: resolveClassColor(ctype),
            value: pdps,
            text: humanize(pdps),
          }))
          .sort((a, b) => b.value - a.value)}
      />
    </div>
  );
};

/** Contribution to the cooperative bosses the selected character sees */
const CoopBars: React.FC<Pick<TStatsPanelProps, 'beats' | 'focus'>> = ({ beats, focus }) => {
  const [isV2, setIsV2] = useState(true);
  const beat = focus ? beats[focus] : undefined;
  const bosses = beat
    ? coopShares(beat.entities, { id: focus!, ctype: beat.ctype, s: beat.s }, isV2)
    : [];
  return (
    <>
      <div className="ui-toolbar flex items-center justify-end px-2 pt-1.5">
        {[false, true].map((v2) => (
          <button
            key={String(v2)}
            type="button"
            aria-pressed={isV2 === v2}
            onClick={() => setIsV2(v2)}
            title={v2 ? "The server's reward share: points^0.65" : 'Plain share of the points'}
            className={`ui-button px-1.5 text-caption ${
              isV2 === v2 ? 'text-hud-accent' : 'text-neutral-400 hover:text-white'
            }`}
          >
            {v2 ? 'v2' : 'v1'}
          </button>
        ))}
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2 flex flex-col gap-2">
        {bosses.map(({ id, name, players }) => (
          <div key={id}>
            <div className="mb-1 text-caption text-neutral-300">{name}</div>
            <Bars
              rows={players.map((player) => ({
                name: player.name,
                color: resolveClassColor(player.ctype),
                value: player.value,
                text: `${(player.share * 100).toFixed(1)}% · ${humanize(player.value)}`,
              }))}
            />
          </div>
        ))}
        {!bosses.length && (
          <div className="flex items-center justify-center h-full italic text-neutral-500">
            no cooperative boss in sight{focus && ` of ${focus}`}
          </div>
        )}
      </div>
    </>
  );
};

/** Gold, XP and DPS over time, read from the history caracAL keeps on disk; PDPS and COOP as they are now */
export const StatsPanel: React.FC<TStatsPanelProps> = ({ beats, rollingDps, focus }) => {
  const [chart, setChart] = useState(CHART.gold);
  const [rangeMs, setRangeMs] = useState(HOUR);
  const samples = useHistory(rangeMs);
  const names = [...new Set(samples.flatMap((sample) => Object.keys(sample.chars)))].sort();
  const colorOf = (name: string) =>
    resolveClassColor(beats[name]?.ctype ?? samples.at(-1)?.chars[name]?.ctype);

  // the page renders 4 times a second, the samples change every 30s
  const gold = useMemo(() => teamGold(samples), [samples]);
  // XP gained within the range, so characters of any level share one scale
  const xp = useMemo(() => {
    const xpStart: Record<string, number> = {};
    return samples.map((sample) => {
      const point: Record<string, number> = { at: sample.at };
      for (const [name, char] of Object.entries(sample.chars)) {
        const total = totalXp(char.level, char.xp);
        xpStart[name] ??= total;
        point[name] = total - xpStart[name];
      }
      return point;
    });
  }, [samples]);
  const dps = useMemo(
    () =>
      samples.map((sample) => {
        const point: Record<string, number> = { at: sample.at };
        for (const [name, char] of Object.entries(sample.chars)) point[name] = char.dps;
        return point;
      }),
    [samples],
  );

  const xAxis = (
    <XAxis
      dataKey="at"
      type="number"
      domain={['dataMin', 'dataMax']}
      tickFormatter={timeTick(rangeMs)}
      {...AXIS}
    />
  );
  const yAxis = <YAxis tickFormatter={humanize} width={44} {...AXIS} />;
  const tooltip = (
    <Tooltip
      labelFormatter={(at) => new Date(at as number).toLocaleString([], { hour12: false })}
      formatter={(value) => humanize(Number(value))}
      contentStyle={{ background: 'rgb(var(--hud-ink) / 0.95)', border: 'none' }}
      labelStyle={{ color: 'rgb(255 255 255 / 0.6)' }}
    />
  );
  const grid = <CartesianGrid stroke="rgb(255 255 255 / 0.08)" vertical={false} />;

  return (
    <div
      data-mark={chart}
      className="ui-panel pointer-events-auto flex flex-col h-[300px] shrink-0 bg-hud-panel/80 backdrop-blur-sm border-r-4 border-hud-accent font-title"
    >
      <div className="ui-tabs flex">
        {Object.values(CHART).map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={chart === name}
            onClick={() => setChart(name)}
            className={`ui-button flex-1 py-1 small-caps text-body ${
              chart === name ? 'bg-hud-accent text-hud-ink' : 'text-neutral-300 hover:text-white'
            }`}
          >
            {name}
          </button>
        ))}
      </div>
      {chart === CHART.pdps && <PdpsBars beats={beats} />}
      {chart === CHART.coop && <CoopBars beats={beats} focus={focus} />}
      {chart !== CHART.pdps && chart !== CHART.coop && (
        <>
          <div className="ui-toolbar flex flex-wrap items-center gap-x-3 px-2 pt-1.5">
            {chart === CHART.gold && (
              <Legend
                items={[
                  [
                    'Total',
                    'rgb(var(--hud-accent))',
                    `${humanize(gold.at(-1)?.value ?? 0)} · ${humanize(perHour(gold))}/h`,
                  ],
                ]}
              />
            )}
            {chart === CHART.xp && (
              <Legend
                items={names.map((name) => [
                  name,
                  colorOf(name),
                  `${humanize(
                    perHour(xp.map((point) => ({ at: point.at, value: point[name] }))),
                  )}/h`,
                ])}
              />
            )}
            {chart === CHART.dps && (
              <Legend
                items={names.map((name) => [name, colorOf(name), humanize(rollingDps[name] ?? 0)])}
              />
            )}
            <div className="flex ml-auto shrink-0">
              {RANGES.map(([label, ms]) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={rangeMs === ms}
                  onClick={() => setRangeMs(ms)}
                  className={`ui-button px-1.5 text-caption ${
                    rangeMs === ms ? 'text-hud-accent' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex-1 min-h-0 px-1 pb-1">
            {samples.length < 2 ? (
              <div className="flex items-center justify-center h-full italic text-neutral-500">
                collecting… a point every 30s
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                {chart === CHART.gold ? (
                  <AreaChart data={gold}>
                    {grid}
                    {xAxis}
                    {/* billions in the bank would flatten an axis from 0, fit the data instead */}
                    <YAxis
                      tickFormatter={humanize}
                      width={44}
                      domain={['auto', 'auto']}
                      {...AXIS}
                    />
                    {tooltip}
                    <Area
                      dataKey="value"
                      name="Gold"
                      stroke="rgb(var(--hud-accent))"
                      fill="rgb(var(--hud-accent) / 0.2)"
                      {...ANIMATION}
                    />
                  </AreaChart>
                ) : (
                  <LineChart data={chart === CHART.xp ? xp : dps}>
                    {grid}
                    {xAxis}
                    {yAxis}
                    {tooltip}
                    {names.map((name) => (
                      <Line
                        key={name}
                        dataKey={name}
                        stroke={colorOf(name)}
                        dot={false}
                        strokeWidth={2}
                        {...ANIMATION}
                      />
                    ))}
                  </LineChart>
                )}
              </ResponsiveContainer>
            )}
          </div>
        </>
      )}
    </div>
  );
};
