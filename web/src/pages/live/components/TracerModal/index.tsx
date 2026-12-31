import { X } from '@phosphor-icons/react';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceArea,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { BANK_CACHE_KEY } from '@/const/live';
import { useHistory } from '@/hooks/useHistory';
import { resolveClassColor } from '@/lib/ecu/lib/colors';
import { humanize } from '@/utils/numbers';
import { itemTitle } from '@/utils/itemInfo';
import { iconStyle } from '@/utils/sprites';

import { Portrait } from '../Portrait';
import { ANIMATION, AXIS, HOUR, RANGES, teamGold, timeTick } from '../StatsPanel/helpers/history';
import { humanize as humanizeKey, parse } from '../StorageTab/helpers/format';
import { EfficiencyView } from './helpers/EfficiencyView';
import {
  cashflow,
  categories,
  deathMarks,
  CAUSE_COLOR,
  exchanges,
  isIncome,
  ledgerRows,
  totalsOf,
  type TCategory,
  type TDeathMark,
  type TExchange,
  type TUpgradeScroll,
  upgrades,
} from './helpers/goldLedger';
import {
  Card,
  CauseBadge,
  COLUMN,
  HALVES,
  IN,
  IN_COLUMN,
  Key,
  OUT,
  OUT_COLUMN,
  percent,
  signed,
  Tile,
} from './helpers/parts';

export type TTracerModalProps = {
  storage: API.TStorage;
  /** for the portraits; a ref, so the feed doesn't render the modal */
  feedRef: React.MutableRefObject<API.TLiveFeed>;
  /** keep it stable, or the memo is lost */
  onClose: () => void;
};

enum TAB {
  gold = 'Gold',
  efficiency = 'Efficiency',
}

type TDeath = API.TDeathRow & { who: string };
type TFlow = ReturnType<typeof cashflow>[number];

// the ledger counts by the hour, so 1h would be a column or two
const LEDGER_RANGES = RANGES.filter(([, ms]) => ms > HOUR);

const CAUSE_TITLE: Record<API.TDeathRow['cause'], string> = {
  mob: 'monster',
  player: 'player',
  harakiri: 'harakiri',
  unknown: 'unknown',
};

const CHART_HEIGHT = 400;
// large, to tell them apart at a glance; an upright phone has half the width, and PHONE_ZOOM doubles them
const MARK_SIZE = matchMedia('(orientation: portrait) and (max-device-width: 600px)').matches
  ? 44
  : 64;
const MARK_STEP = MARK_SIZE * 0.75;

type TDeathMarkerProps = TDeathMark & {
  beat?: API.TBeat;
  // filled in by recharts
  cx?: number;
  cy?: number;
};

/** Who died, standing on the gold line, of what and how often under it; those of one column stand side by side */
const DeathMarker: React.FC<TDeathMarkerProps> = ({ who, causes, row, beat, cx = 0, cy = 0 }) => (
  <foreignObject
    // away from the edge it is near
    x={Math.max(8, cx - MARK_SIZE / 2) + row * MARK_STEP * (cx > 200 ? -1 : 1)}
    y={Math.max(0, cy - MARK_SIZE)}
    width={MARK_SIZE}
    height={MARK_SIZE * 1.5}
    className="overflow-visible"
  >
    {/* a hard 1px edge around the shapes lifts them off the line; each draws its own, a filter here costs most of the frame rate */}
    <div className="ledger-death flex flex-col items-center text-title text-white [-webkit-text-stroke:2px_#000] [paint-order:stroke_fill]">
      <div
        className="flex items-center justify-center"
        style={{ width: MARK_SIZE, height: MARK_SIZE }}
      >
        {beat ? (
          <Portrait skin={beat.skin} cx={beat.cx} isEdged className="w-full h-full" />
        ) : (
          who.charAt(0)
        )}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-0.5 mt-1 text-body leading-none">
        {causes.map(([cause, count]) => (
          <React.Fragment key={cause}>
            <CauseBadge
              cause={cause}
              size={MARK_SIZE * 0.36}
              className="shadow-[0_0_0_1px_#000]"
            />
            {count > 1 && `×${count}`}
          </React.Fragment>
        ))}
      </div>
    </div>
  </foreignObject>
);

const deathText = ({ who, cause, by, tome, lostGold }: TDeath) =>
  [
    `${who}: ${by ? G.monsters[by]?.name ?? by : CAUSE_TITLE[cause]}`,
    tome && 'tome burned',
    lostGold > 0 && `lost ${humanize(lostGold)}`,
  ]
    .filter(Boolean)
    .join(' · ');

const dayTime = (at: number) =>
  new Date(at).toLocaleString([], {
    hour12: false,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

type TBreakdownProps = { title: string; rows: TCategory[]; total: number; isIn: boolean };

/** One row per category, its items under it when opened */
const Breakdown: React.FC<TBreakdownProps> = ({ title, rows, total, isIn }) => {
  const sign = isIn ? 1 : -1;
  const color = isIn ? IN : OUT;
  return (
    <Card
      title={title}
      aside={<span className={`ledger-amount ${color}`}>{signed(sign * total)}</span>}
    >
      {rows.map((row) => (
        <details key={row.title} className="text-caption">
          <summary className="grid grid-cols-[11.5rem_1fr_7rem] items-center gap-2 py-0.5 cursor-pointer list-none hover:bg-white/5">
            <span className="truncate text-neutral-200">{row.title}</span>
            <span className="ledger-meter">
              <span
                className={`ledger-meter__fill ${isIn ? 'is-in' : 'is-out'}`}
                style={{ width: percent(row.gold, rows[0].gold).replace('<', '') }}
              />
            </span>
            <span className={`text-right ${color}`}>
              <span className="ledger-amount">{signed(sign * row.gold)}</span>{' '}
              <span className="text-neutral-400">{percent(row.gold, total)}</span>
            </span>
          </summary>
          <div className="pl-3 pb-1">
            {row.items.map(({ kind, item, gold }) => (
              <div key={item} className="flex items-center gap-2 text-neutral-400">
                {kind !== 'shoot' && G.items[item] && (
                  <span style={iconStyle(G.items[item].skin || item, 20)} />
                )}
                <span className="flex-1 min-w-0 truncate">
                  {(kind === 'shoot' ? G.monsters : G.items)[item]?.name ?? item}
                </span>
                {humanize(gold)}
              </div>
            ))}
          </div>
        </details>
      ))}
      {!rows.length && <div className="italic text-caption text-neutral-500">nothing yet</div>}
    </Card>
  );
};

const ItemIcon: React.FC<{ item: string | null }> = ({ item }) =>
  item && G.items[item] ? (
    <span className="shrink-0" style={iconStyle(G.items[item].skin || item, 20)} />
  ) : (
    <span className="shrink-0 w-5" />
  );

/** One item put in, and the share of its prizes each one had */
const ExchangeSource: React.FC<TExchange> = ({ from, fromLevel, times, prizes }) => (
  <details open className="text-caption">
    <summary className="flex items-center gap-2 cursor-pointer list-none border-b border-white/10 hover:bg-white/5">
      <ItemIcon item={from} />
      <span className="flex-1 min-w-0 truncate text-body text-neutral-100">
        {itemTitle({ name: from, level: fromLevel })}
      </span>
      <span className="text-neutral-400">{times} prizes</span>
    </summary>
    {prizes.map(({ got, times: came, q }) => (
      <div
        key={String(got)}
        className="grid grid-cols-[20px_1fr_5rem_2.5rem_2.5rem] items-center gap-2 py-0.5"
      >
        <ItemIcon item={got} />
        <span className="truncate text-neutral-200">
          {got === null ? 'Nothing' : G.items[got]?.name ?? humanizeKey(got)}
          {q > came && <span className="text-neutral-400"> {humanize(q)}</span>}
        </span>
        <span className="ledger-meter">
          <span
            className="ledger-meter__fill is-in"
            style={{ width: `${(100 * came) / prizes[0].times}%` }}
          />
        </span>
        <span className="text-right text-neutral-200">×{came}</span>
        <span className="text-right text-neutral-400">{percent(came, times)}</span>
      </div>
    ))}
  </details>
);

const UPGRADE_ROW = 'grid grid-cols-[20px_1fr_3rem_6.5rem_3.5rem] items-center gap-2 py-0.5';

const winRate = ({ wins, times }: { wins: number; times: number }) =>
  `${percent(wins, times)} of ${times}`;

/** One scroll, the items it went into, and their levels when opened */
const UpgradeScroll: React.FC<TUpgradeScroll> = ({ scroll, items, gold, ...tries }) => (
  <details open className="text-caption">
    <summary className="flex items-center gap-2 cursor-pointer list-none border-b border-white/10 hover:bg-white/5">
      <ItemIcon item={scroll} />
      <span className="flex-1 min-w-0 truncate text-body text-neutral-100">
        {scroll ? itemTitle({ name: scroll }) : 'Offering only'}
      </span>
      <span className="text-neutral-400">{winRate(tries)}</span>
      <span className="w-14 text-right text-neutral-100">{humanize(gold)}</span>
    </summary>
    {items.map(({ item, levels, ...own }) => (
      <details key={item}>
        <summary className={`${UPGRADE_ROW} cursor-pointer list-none hover:bg-white/5`}>
          <ItemIcon item={item} />
          <span className="truncate text-neutral-200">{itemTitle({ name: item })}</span>
          <span className="ledger-meter">
            <span
              className="ledger-meter__fill is-out"
              style={{ width: percent(own.gold, items[0].gold).replace('<', '') }}
            />
          </span>
          <span className="text-right text-neutral-400">{winRate(own)}</span>
          <span className="text-right text-neutral-200">{humanize(own.gold)}</span>
        </summary>
        {levels.map(({ level, ...at }) => (
          <div key={level} className={`${UPGRADE_ROW} text-neutral-400`}>
            <span className="col-start-2">from +{level}</span>
            <span className="col-start-4 text-right">{winRate(at)}</span>
            <span className="text-right">{humanize(at.gold)}</span>
          </div>
        ))}
      </details>
    ))}
  </details>
);

type TFlowTooltipProps = {
  flows: TFlow[];
  deaths: TDeath[];
  bucketMs: number;
  // filled in by recharts
  active?: boolean;
  label?: number;
  payload?: { value?: number }[];
};

const FlowTooltip: React.FC<TFlowTooltipProps> = ({
  flows,
  deaths,
  bucketMs,
  active,
  label,
  payload,
}) => {
  if (!active || !label) return null;
  const from = label - (label % bucketMs);
  const flow = flows.find(({ at }) => at === from);
  return (
    <div className="recharts-default-tooltip px-3 py-1.5 bg-hud-ink/95 text-caption text-neutral-200">
      <div className="text-neutral-400">
        {dayTime(from)} – {dayTime(from + bucketMs)}
      </div>
      <div className={IN}>Income {signed(flow?.income ?? 0)}</div>
      <div className={OUT}>Expense {signed(-(flow?.expense ?? 0))}</div>
      <div className="text-hud-accent">Team gold {humanize(Number(payload?.[0]?.value ?? 0))}</div>
      {deaths
        .filter(({ at }) => at >= from && at < from + bucketMs)
        .slice(0, 5)
        .map((death) => (
          <div key={`${death.who}:${death.at}`} className="flex items-center gap-1">
            <CauseBadge cause={death.cause} /> {deathText(death)}
          </div>
        ))}
    </div>
  );
};

// index.html has no viewport tag, so a phone shows a 980px page at less than half size
const PHONE_ZOOM = '[@media(orientation:portrait)_and_(max-device-width:600px)]:[zoom:2]';
const PHONE_FULL = '[@media(orientation:portrait)_and_(max-device-width:600px)]:max-h-none';
// the tabs need its room
const PHONE_HIDDEN = '[@media(orientation:portrait)_and_(max-device-width:600px)]:hidden';

/** Where the team's gold comes from and goes, and how well it farms, from the bots' ledger; memo: the page renders 4 times a second */
export const TracerModal = React.memo<TTracerModalProps>(({ storage, feedRef, onClose }) => {
  const [tab, setTab] = useState(TAB.gold);
  const [rangeMs, setRangeMs] = useState(24 * HOUR);
  const samples = useHistory(rangeMs);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [onClose]);

  // the HUD's bars and filters behind the modal cost it half its frame rate
  useEffect(() => {
    const root = document.documentElement;
    if (root.hasAttribute('data-low-performance')) return;
    root.setAttribute('data-low-performance', '');
    return () => root.removeAttribute('data-low-performance');
  }, []);

  // the same array until new samples come, or recharts animates again on every render
  const gold = useMemo(() => teamGold(samples), [samples]);
  const from = gold[0]?.at ?? Infinity;
  const until = gold.at(-1)?.at ?? from;
  const allTrades = ledgerRows<API.TTradeRow>(storage, 'tradeLog');
  const allKills = ledgerRows<API.TKillRow>(storage, 'killLog');
  // 6h goes by the quarter where the ledger does, older ledgers only know the hour; a week of hours would be slivers
  const hasQuarters = [...allTrades, ...allKills].some(({ at }) => at >= from && at % HOUR);
  const shortMs = hasQuarters ? HOUR / 4 : HOUR;
  const bucketMs = rangeMs > 24 * HOUR ? 6 * HOUR : rangeMs > 6 * HOUR ? HOUR : shortMs;
  const isInRange = ({ at }: { at: number }) => at + Math.min(bucketMs, HOUR) > from;
  const trades = allTrades.filter(isInRange);
  const deaths = ledgerRows<API.TDeathRow>(storage, 'deathLog')
    .filter(({ at }) => at >= from)
    .sort((a, b) => b.at - a.at);
  const exchanged = exchanges(
    ledgerRows<API.TExchangeRow>(storage, 'exchangeLog').filter(isInRange),
  );
  // its rows are whole hours in every range
  const upgraded = upgrades(
    ledgerRows<API.TUpgradeRow>(storage, 'upgradeLog').filter(({ at }) => at + HOUR > from),
  );
  const { income, expense } = totalsOf(trades);
  const spent = categories(trades.filter((trade) => !isIncome(trade)));

  const flows = cashflow(trades, bucketMs);
  const maxIn = Math.max(0, ...flows.map((flow) => flow.income));
  const maxOut = Math.max(0, ...flows.map((flow) => flow.expense));
  const flowSpan = maxIn + maxOut || 1;

  // whole buckets, or the one under way would be a sliver
  const start = Math.floor(from / bucketMs) * bucketMs;
  const end = Math.ceil(until / bucketMs) * bucketMs;
  const tickMs = rangeMs > 24 * HOUR ? 24 * HOUR : rangeMs / 6;
  // a stretch about as wide as two faces
  const markMs = rangeMs > 24 * HOUR ? 24 * HOUR : rangeMs > 6 * HOUR ? 3 * HOUR : HOUR;
  const timeTicks: number[] = [];
  // no samples yet: start and end are both Infinity, a loop without end
  if (gold.length)
    for (let at = Math.ceil(start / tickMs) * tickMs; at <= end; at += tickMs) timeTicks.push(at);

  const values = gold.map(({ value }) => value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = high - low || 1;
  const change = gold.length ? gold.at(-1)!.value - gold[0].value : 0;
  const hours = gold.length ? (until - from) / HOUR : 0;

  const carried = gold.at(-1)?.value ?? 0;
  const bank = Number(
    parse(storage.local[BANK_CACHE_KEY] ?? storage.session[BANK_CACHE_KEY])?.gold ?? 0,
  );

  const lastChars: API.THistorySample['chars'] = Object.assign(
    {},
    ...samples.map((sample) => sample.chars),
  );
  const people = [
    ...new Set([...Object.keys(lastChars), ...[...trades, ...deaths].map(({ who }) => who)]),
  ].sort();

  return (
    <div
      className={`pointer-events-auto fixed inset-0 z-50 flex items-center justify-center p-2 bg-black/60 ${PHONE_ZOOM}`}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Tracer"
        data-mark="Tracer"
        className={`ui-panel flex flex-col w-full max-w-[1000px] h-full max-h-[88vh] bg-hud-panel/95 border-t-4 border-hud-accent font-title ${PHONE_FULL}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="ui-head flex items-center gap-2 px-3 py-2 border-b border-white/10">
          <span className={`ui-title small-caps text-lg text-hud-accent ${PHONE_HIDDEN}`}>
            Tracer
          </span>
          <div className="ui-tabs flex">
            {Object.values(TAB).map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={tab === name}
                onClick={() => setTab(name)}
                className={`ui-button px-2 small-caps text-body ${
                  tab === name ? 'bg-hud-accent text-hud-ink' : 'text-neutral-300 hover:text-white'
                }`}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="ui-toolbar flex ml-auto">
            {LEDGER_RANGES.map(([label, ms]) => (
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
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="ui-button is-close text-neutral-300 hover:text-white"
          >
            <X size={20} weight="bold" />
          </button>
        </div>
        <div className="flex-1 overflow-auto p-3 flex flex-col gap-2 [&>*]:shrink-0">
          {tab === TAB.efficiency ? (
            <EfficiencyView
              kills={allKills.filter(isInRange)}
              trades={trades}
              deaths={deaths}
              samples={samples}
              feedRef={feedRef}
              axis={{ start, end, ticks: timeTicks, bucketMs, rangeMs, until }}
            />
          ) : (
            <>
              <div className={`ledger-tiles ${HALVES} gap-y-5`}>
                <div className="grid grid-cols-2 gap-2">
                  <Tile
                    title="Account gold"
                    tone="gold"
                    value={humanize(bank + carried)}
                    note={`bank ${humanize(bank)} · carried ${humanize(carried)}`}
                  />
                  <Tile
                    title="Carried change"
                    value={signed(change)}
                    tone={change < 0 ? 'out' : 'in'}
                    note={`${signed(hours ? change / hours : 0)}/h`}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Tile
                    title="Income"
                    value={signed(income)}
                    tone="in"
                    note={`${percent(Math.max(0, income - expense), income)} kept`}
                  />
                  <Tile
                    title="Spending"
                    value={signed(-expense)}
                    tone="out"
                    note={
                      spent.length ? `${spent[0].title} ${percent(spent[0].gold, expense)}` : '—'
                    }
                  />
                </div>
              </div>

              <Card
                title="Cashflow"
                aside={
                  <span className="flex flex-wrap gap-x-3">
                    <Key mark="■" className={IN} text="income" />
                    <Key mark="■" className={OUT} text="expense" />
                    <Key mark="━" className="text-hud-accent" text="team gold" />
                  </span>
                }
              >
                {gold.length < 2 ? (
                  <div className="italic text-neutral-500">collecting… a point every 30s</div>
                ) : (
                  <div style={{ height: CHART_HEIGHT }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={gold} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
                        <defs>
                          <linearGradient id="ledger-gold" x1="0" y1="0" x2="0" y2="1">
                            <stop
                              offset="0"
                              stopColor="rgb(var(--hud-accent))"
                              stopOpacity={0.35}
                            />
                            <stop offset="1" stopColor="rgb(var(--hud-accent))" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke="rgb(255 255 255 / 0.08)" vertical={false} />
                        <XAxis
                          dataKey="at"
                          type="number"
                          domain={[start, end]}
                          ticks={timeTicks}
                          tickFormatter={timeTick(rangeMs)}
                          {...AXIS}
                        />
                        <YAxis
                          tickFormatter={humanize}
                          width={52}
                          domain={[-maxOut, maxIn + flowSpan]}
                          ticks={[...new Set([-maxOut, 0, maxIn])]}
                          {...AXIS}
                        />
                        {/* two lanes over one time axis: the gold line above, the columns below */}
                        <YAxis
                          yAxisId="gold"
                          orientation="right"
                          tickFormatter={humanize}
                          width={52}
                          // room for a character above the line's top
                          domain={[low - span * 2.4, high + span * 0.7]}
                          ticks={[...new Set([low, high])]}
                          {...AXIS}
                        />
                        <Tooltip
                          content={
                            <FlowTooltip flows={flows} deaths={deaths} bucketMs={bucketMs} />
                          }
                        />
                        {flows.flatMap(({ at, income: earned, expense: paid }) => [
                          earned > 0 && (
                            <ReferenceArea
                              key={`in:${rangeMs}:${at}`}
                              x1={at}
                              x2={at + bucketMs}
                              y1={0}
                              y2={earned}
                              ifOverflow="hidden"
                              shape={IN_COLUMN}
                            />
                          ),
                          paid > 0 && (
                            <ReferenceArea
                              key={`out:${rangeMs}:${at}`}
                              x1={at}
                              x2={at + bucketMs}
                              y1={0}
                              y2={-paid}
                              ifOverflow="hidden"
                              shape={OUT_COLUMN}
                            />
                          ),
                        ])}
                        <ReferenceLine y={0} stroke="rgb(255 255 255 / 0.35)" />
                        <Area
                          yAxisId="gold"
                          dataKey="value"
                          stroke="rgb(var(--hud-accent))"
                          strokeWidth={2}
                          fill="url(#ledger-gold)"
                          baseValue={low - span * 0.2}
                          {...ANIMATION}
                        />
                        {/* the rest of the bucket under way, at this range's average rate */}
                        <ReferenceLine
                          yAxisId="gold"
                          segment={[
                            { x: until, y: carried },
                            {
                              x: end,
                              y: carried + (hours ? change / hours / HOUR : 0) * (end - until),
                            },
                          ]}
                          stroke="rgb(var(--hud-accent))"
                          strokeWidth={2}
                          strokeDasharray="4 4"
                          ifOverflow="hidden"
                        />
                        {deathMarks(deaths, markMs).map((mark) => (
                          <ReferenceDot
                            key={`${rangeMs}:${mark.who}:${mark.at}`}
                            yAxisId="gold"
                            x={mark.at}
                            y={gold.filter((point) => point.at <= mark.at).at(-1)?.value}
                            shape={({ cx, cy }: { cx?: number; cy?: number }) => (
                              <DeathMarker
                                {...mark}
                                beat={feedRef.current.beats[mark.who]}
                                cx={cx}
                                cy={cy}
                              />
                            )}
                          />
                        ))}
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Card>

              <div className={`${HALVES} gap-y-2`}>
                <div className={COLUMN}>
                  <Breakdown
                    title="Income"
                    rows={categories(trades.filter(isIncome))}
                    total={income}
                    isIn
                  />
                  <Card
                    title="Upgrades"
                    aside={
                      <span className="text-caption text-neutral-400">
                        success · scroll cost{rangeMs > 48 * HOUR && ' · last 2 days only'}
                      </span>
                    }
                  >
                    <div className="flex flex-col gap-3">
                      {upgraded.map((used) => (
                        <UpgradeScroll key={String(used.scroll)} {...used} />
                      ))}
                    </div>
                    {!upgraded.length && (
                      <div className="italic text-caption text-neutral-500">none in this range</div>
                    )}
                  </Card>
                  <Card title="Exchanges">
                    <div className="flex flex-col gap-3">
                      {exchanged.map((source) => (
                        <ExchangeSource key={`${source.from}:${source.fromLevel}`} {...source} />
                      ))}
                    </div>
                    {!exchanged.length && (
                      <div className="italic text-caption text-neutral-500">none in this range</div>
                    )}
                  </Card>
                </div>
                <div className={COLUMN}>
                  <Breakdown title="Expense" rows={spent} total={expense} isIn={false} />
                  <Card title="By character">
                    <table className="w-full text-caption text-right">
                      <thead className="text-neutral-400">
                        <tr>
                          <th className="text-left font-normal">Name</th>
                          <th className="font-normal">Carried</th>
                          <th className="font-normal">In</th>
                          <th className="font-normal">Out</th>
                          <th className="font-normal">Deaths</th>
                        </tr>
                      </thead>
                      <tbody>
                        {people.map((name) => {
                          const beat = feedRef.current.beats[name];
                          const own = totalsOf(trades.filter(({ who }) => who === name));
                          return (
                            <tr key={name}>
                              <td
                                className="text-left"
                                style={{ color: resolveClassColor(lastChars[name]?.ctype) }}
                              >
                                <span className="flex items-center gap-1">
                                  <span className="shrink-0 w-8 h-8">
                                    {beat && (
                                      <Portrait
                                        skin={beat.skin}
                                        cx={beat.cx}
                                        className="w-full h-full"
                                      />
                                    )}
                                  </span>
                                  {name}
                                </span>
                              </td>
                              <td className="text-neutral-200">
                                {humanize(lastChars[name]?.gold ?? 0)}
                              </td>
                              <td className={IN}>{signed(own.income)}</td>
                              <td className={OUT}>{signed(-own.expense)}</td>
                              <td className="text-neutral-200">
                                {deaths.filter(({ who }) => who === name).length}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </Card>
                  <Card
                    title={`Deaths ${deaths.length}`}
                    aside={
                      <span className="flex flex-wrap gap-x-3 text-caption text-neutral-300">
                        {(Object.keys(CAUSE_COLOR) as API.TDeathRow['cause'][]).map((cause) => (
                          <span key={cause} className="flex items-center gap-1">
                            <CauseBadge cause={cause} /> {CAUSE_TITLE[cause]}
                          </span>
                        ))}
                      </span>
                    }
                  >
                    <div className="max-h-40 overflow-y-auto text-caption">
                      {deaths.map((death) => (
                        <div key={`${death.who}:${death.at}`} className="flex gap-2">
                          <CauseBadge cause={death.cause} />
                          <span className="flex-1 min-w-0 text-neutral-200">
                            {deathText(death)}
                          </span>
                          <span className="shrink-0 text-neutral-400">{dayTime(death.at)}</span>
                        </div>
                      ))}
                      {!deaths.length && (
                        <div className="italic text-neutral-500">none in this range</div>
                      )}
                    </div>
                  </Card>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
});
TracerModal.displayName = 'TracerModal';
