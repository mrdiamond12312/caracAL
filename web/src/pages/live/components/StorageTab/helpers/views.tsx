import React, { useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { MonsterPortrait } from '../../Portrait';
import { ANIMATION } from '../../StatsPanel/helpers/history';
import { nameOf, relative } from './format';

const DAY = 86_400_000;
// run logs (cryptRun:<name>) older than this are history, not worth a card
export const STALE_RUN_MS = 3 * DAY;

/** the newest timestamp anywhere in a stored value, for telling old logs apart */
export const newestTime = (value: unknown): number => {
  if (typeof value === 'number') return value > 1.5e12 && value < 2.5e12 ? value : 0;
  if (!value || typeof value !== 'object') return 0;
  return Math.max(0, ...Object.values(value).map(newestTime));
};

/** 1h 56m ago -> 1h: the age in its largest unit, for tight rows */
const age = (time: number) => relative(time).split(' ')[0];

const where = (map?: string, x?: number, y?: number) =>
  map ? `${nameOf(map)}${x !== undefined ? ` (${Math.round(x)}, ${Math.round(y ?? 0)})` : ''}` : '—';

/** a fold that starts closed, the realm or merchant in its summary */
const Fold: React.FC<{ summary: React.ReactNode; children: React.ReactNode; isOpen?: boolean }> = ({
  summary,
  children,
  isOpen,
}) => (
  <details open={isOpen} className="group">
    <summary className="cursor-pointer list-none flex items-baseline gap-2 py-0.5 hover:text-white">
      <span className="text-hud-accent transition-transform group-open:rotate-90">›</span>
      {summary}
    </summary>
    <div className="pl-4 pb-1">{children}</div>
  </details>
);

type TChest = { x: number; y: number; map: string; chest: string; items?: number; mtype?: string; at?: number };

/**
 * Every character's chestSources:<name>:<realm>, poured into one list per realm; a chest two
 * characters both logged shows once.
 */
export const ChestsView: React.FC<{ parts: Record<string, unknown> }> = ({ parts }) => {
  const realms = new Map<string, Map<string, TChest>>();
  for (const [sub, value] of Object.entries(parts)) {
    const realm = sub.split(':').at(-1) ?? sub;
    const list = realms.get(realm) ?? new Map<string, TChest>();
    for (const [id, chest] of Object.entries((value ?? {}) as Record<string, TChest>)) list.set(id, chest);
    realms.set(realm, list);
  }
  const sorted = [...realms].filter(([, list]) => list.size).sort(([a], [b]) => a.localeCompare(b));
  if (!sorted.length) return <span className="text-neutral-500">none</span>;
  return (
    <div className="flex flex-col">
      {sorted.map(([realm, list]) => {
        const chests = [...list].sort(([, a], [, b]) => (b.at ?? 0) - (a.at ?? 0));
        return (
          <Fold
            key={realm}
            summary={
              <>
                <span className="text-neutral-100">{realm}</span>
                <span className="text-neutral-400">{chests.length} chests</span>
                {chests[0][1].at && (
                  <span className="ml-auto text-sky-300">{relative(chests[0][1].at)}</span>
                )}
              </>
            }
          >
            <div className="flex flex-col">
              {chests.map(([id, chest]) => (
                <div
                  key={id}
                  title={`${id} · ${where(chest.map, chest.x, chest.y)}`}
                  className="flex items-baseline gap-2 whitespace-nowrap"
                >
                  <span className="w-9 shrink-0 text-neutral-500">{id.slice(0, 4)}</span>
                  <span className="flex-1 min-w-0 truncate text-neutral-100">
                    {chest.mtype ? nameOf(chest.mtype) : '—'}
                  </span>
                  <span className="max-w-[35%] truncate text-neutral-400">{nameOf(chest.map)}</span>
                  <span className="w-6 shrink-0 text-right text-hud-accent">{chest.items ?? 0}×</span>
                  <span className="w-9 shrink-0 text-right text-sky-300">{chest.at ? age(chest.at) : ''}</span>
                </div>
              ))}
            </div>
          </Fold>
        );
      })}
    </div>
  );
};

type TSighting = {
  realm?: string;
  map?: string;
  x?: number;
  y?: number;
  hp?: number;
  seenAt?: number;
  target?: string | null;
};

/** realmSightings: each boss with its sprite, newest first; the realm already says the server */
export const SightingsView: React.FC<{ value: Record<string, TSighting> }> = ({ value }) => (
  <div className="flex flex-col gap-1">
    {Object.entries(value)
      .sort(([, a], [, b]) => (b.seenAt ?? 0) - (a.seenAt ?? 0))
      .map(([mtype, seen]) => {
        return (
          <div key={mtype} className="flex items-center gap-2">
            <div className="flex items-end justify-center w-8 h-8 shrink-0">
              <MonsterPortrait mtype={mtype} className="max-w-8 max-h-8" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline gap-2">
                <span className="text-neutral-100">{nameOf(mtype)}</span>
                <span className="text-hud-accent">{seen.realm}</span>
                {seen.seenAt && <span className="ml-auto text-sky-300">{relative(seen.seenAt)}</span>}
              </div>
              <div
                title={where(seen.map, seen.x, seen.y)}
                className="flex items-baseline gap-2 whitespace-nowrap text-neutral-400"
              >
                <span className="min-w-0 truncate">{seen.map ? nameOf(seen.map) : '—'}</span>
                {seen.hp !== undefined && (
                  <span className="shrink-0 text-hud-hp">{seen.hp.toLocaleString()} hp</span>
                )}
                {seen.target && <span className="ml-auto min-w-0 truncate">→ {seen.target}</span>}
              </div>
            </div>
          </div>
        );
      })}
  </div>
);

type TSlot = { attempts: number; zeros: number; highs: number };

const COLUMNS = 7;

/** luckySlotTally: each merchant's 42 slots as the 7×6 grid they sit in */
export const LuckySlotsView: React.FC<{ value: Record<string, { found?: number; slots?: TSlot[] }> }> = ({
  value,
}) => (
  <div className="flex flex-col gap-2">
    {Object.entries(value).map(([merchant, tally]) => {
      const slots = tally.slots ?? [];
      const best = Math.max(1, ...slots.map((slot) => slot.highs / Math.max(1, slot.attempts)));
      return (
        <div key={merchant}>
          <div className="flex items-baseline gap-2">
            <span className="text-neutral-100">{merchant}</span>
            {tally.found !== undefined && <span className="text-neutral-400">found {tally.found}</span>}
          </div>
          <div className="grid gap-px" style={{ gridTemplateColumns: `repeat(${COLUMNS}, minmax(0, 1fr))` }}>
            {slots.map((slot, index) => {
              const rate = slot.highs / Math.max(1, slot.attempts);
              return (
                <div
                  key={index}
                  title={`slot ${index}: ${slot.highs} highs, ${slot.zeros} zeros in ${slot.attempts} tries`}
                  className="flex flex-col items-center py-0.5 leading-4"
                  // brighter slots rolled high more often
                  style={{ background: `rgb(var(--hud-accent) / ${(0.08 + 0.45 * (rate / best)).toFixed(2)})` }}
                >
                  <span className="text-neutral-100">{slot.highs}</span>
                  <span className={slot.zeros ? 'text-hud-hp' : 'text-neutral-500'}>{slot.zeros}</span>
                </div>
              );
            })}
          </div>
        </div>
      );
    })}
    <div className="text-neutral-500">top: highs · bottom: zeros · hover a slot for its tries</div>
  </div>
);

/** realmPings: one tab per realm, its last samples as a line */
export const PingsView: React.FC<{ value: Record<string, { samples?: number[]; at?: number }> }> = ({
  value,
}) => {
  const realms = Object.keys(value).sort();
  const [picked, setPicked] = useState<string>();
  const realm = picked && value[picked] ? picked : realms[0];
  const samples = (realm && value[realm].samples) || [];
  // the storage is parsed anew every few seconds, the pings in it mostly stay
  const points = useMemo(() => samples.map((ms, index) => ({ index, ms })), [samples.join()]);
  if (!realm) return <span className="text-neutral-500">none</span>;
  const sorted = [...samples].sort((a, b) => a - b);
  const avg = samples.reduce((sum, ms) => sum + ms, 0) / Math.max(1, samples.length);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-1">
        {realms.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={name === realm}
            onClick={() => setPicked(name)}
            className={`ui-button px-1.5 ${
              name === realm ? 'bg-hud-accent text-hud-ink' : 'bg-white/10 text-neutral-300 hover:text-white'
            }`}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="flex gap-3 text-neutral-400">
        <span>
          avg <span className="text-neutral-100">{Math.round(avg)}ms</span>
        </span>
        <span>
          best <span className="text-neutral-100">{sorted[0] ?? '—'}ms</span>
        </span>
        <span>
          p95 <span className="text-neutral-100">{sorted[Math.floor(sorted.length * 0.95)] ?? '—'}ms</span>
        </span>
        {value[realm].at && <span className="ml-auto text-sky-300">{relative(value[realm].at!)}</span>}
      </div>
      <div className="h-28">
        <ResponsiveContainer>
          <LineChart data={points}>
            <CartesianGrid stroke="rgb(255 255 255 / 0.08)" vertical={false} />
            <XAxis dataKey="index" hide />
            <YAxis width={36} tick={{ fill: '#a3a3a3', fontSize: 12 }} domain={['dataMin - 5', 'dataMax + 5']} />
            <Tooltip
              contentStyle={{ background: 'rgb(var(--hud-panel))', border: 'none' }}
              formatter={(ms: number) => [`${ms}ms`, 'ping']}
              labelFormatter={() => ''}
            />
            <Line dataKey="ms" stroke="rgb(var(--hud-accent))" dot={false} {...ANIMATION} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
