import React, { useState } from 'react';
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

export type TStatsPanelProps = {
  beats: Record<string, API.TBeat>;
  rollingDps: Record<string, number>;
};

enum CHART {
  gold = 'Gold',
  xp = 'XP',
  dps = 'DPS',
}

const HOUR = 3600e3;
const RANGES: [label: string, ms: number][] = [
  ['1h', HOUR],
  ['6h', 6 * HOUR],
  ['24h', 24 * HOUR],
  ['7d', 7 * 24 * HOUR],
];

const timeTick = (rangeMs: number) => (at: number) =>
  new Date(at).toLocaleString([], {
    hour12: false,
    ...(rangeMs > 24 * HOUR ? { weekday: 'short' } : { hour: '2-digit', minute: '2-digit' }),
  });

const AXIS = { stroke: 'rgb(255 255 255 / 0.35)', fontSize: 12, tickLine: false };

/** change per hour between the first and last point that have the value */
const perHour = (points: { at: number; value?: number }[]) => {
  const known = points.filter((point) => point.value !== undefined);
  if (known.length < 2) return 0;
  const first = known[0];
  const last = known[known.length - 1];
  return ((last.value! - first.value!) * HOUR) / Math.max(1, last.at - first.at);
};

const Legend: React.FC<{ items: [name: string, color: string, text: string][] }> = ({ items }) => (
  <div className="flex flex-wrap gap-x-3 text-caption">
    {items.map(([name, color, text]) => (
      <span key={name}>
        <span style={{ color }}>{name}</span> <span className="text-neutral-300">{text}</span>
      </span>
    ))}
  </div>
);

/** Gold, XP and DPS over time, read from the history caracAL keeps on disk */
export const StatsPanel: React.FC<TStatsPanelProps> = ({ beats, rollingDps }) => {
  const [chart, setChart] = useState(CHART.gold);
  const [rangeMs, setRangeMs] = useState(HOUR);
  const samples = useHistory(rangeMs);
  const names = [...new Set(samples.flatMap((sample) => Object.keys(sample.chars)))].sort();
  const colorOf = (name: string) =>
    resolveClassColor(beats[name]?.ctype ?? samples.at(-1)?.chars[name]?.ctype);

  // the merchant collects everyone's gold, so the team total is what counts
  // a character missing from a sample (reconnecting) keeps its last gold, so the total doesn't dive
  const lastGold: Record<string, number> = {};
  const gold = samples.map((sample) => {
    for (const [name, char] of Object.entries(sample.chars))
      if (typeof char.gold === 'number') lastGold[name] = char.gold;
    return { at: sample.at, value: Object.values(lastGold).reduce((sum, value) => sum + value, 0) };
  });
  // XP gained within the range, so characters of any level share one scale
  const xpStart: Record<string, number> = {};
  const xp = samples.map((sample) => {
    const point: Record<string, number> = { at: sample.at };
    for (const [name, char] of Object.entries(sample.chars)) {
      const total = totalXp(char.level, char.xp);
      xpStart[name] ??= total;
      point[name] = total - xpStart[name];
    }
    return point;
  });
  const dps = samples.map((sample) => {
    const point: Record<string, number> = { at: sample.at };
    for (const [name, char] of Object.entries(sample.chars)) point[name] = char.dps;
    return point;
  });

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
      <div className="ui-toolbar flex items-center gap-2 px-2 pt-1.5">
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
              `${humanize(perHour(xp.map((point) => ({ at: point.at, value: point[name] }))))}/h`,
            ])}
          />
        )}
        {chart === CHART.dps && (
          <Legend
            items={names.map((name) => [
              name,
              colorOf(name),
              `${humanize(rollingDps[name] ?? 0)} · PDPS ${humanize(beats[name]?.pdps ?? 0)}`,
            ])}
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
                <YAxis tickFormatter={humanize} width={44} domain={['auto', 'auto']} {...AXIS} />
                {tooltip}
                <Area
                  dataKey="value"
                  name="Gold"
                  stroke="rgb(var(--hud-accent))"
                  fill="rgb(var(--hud-accent) / 0.2)"
                  isAnimationActive={false}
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
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            )}
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
};
