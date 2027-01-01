import { Check, X } from '@phosphor-icons/react';
import React from 'react';

import { BANK_CACHE_KEY } from '@/const/live';
import { iconStyle } from '@/utils/sprites';

import {
  SECTIONS,
  asTime,
  bareKey,
  isItemCounts,
  isPosition,
  labelOf,
  nameOf,
  parse,
  relative,
  titleOf,
} from './helpers/format';
import {
  ChestsView,
  LuckySlotsView,
  PingsView,
  STALE_RUN_MS,
  SightingsView,
  newestTime,
} from './helpers/views';

type TValueProps = { value: unknown; depth?: number };

const isPlain = (value: unknown) => value === null || typeof value !== 'object';

const Chip: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="px-1.5 bg-white/10 text-neutral-100">{children}</span>
);

/** One stored value, worded for reading: names from G, times relative, items as icons */
const Value: React.FC<TValueProps> = ({ value, depth = 0 }) => {
  if (value === undefined || value === null || value === 'undefined')
    return <span className="text-neutral-500">—</span>;
  if (typeof value === 'boolean')
    return value ? (
      <Check weight="bold" className="inline text-green-400" />
    ) : (
      <X weight="bold" className="inline text-hud-hp" />
    );
  const time = asTime(value);
  if (time !== undefined)
    return (
      <span title={new Date(time).toLocaleString()} className="text-sky-300">
        {relative(time)}
      </span>
    );
  if (typeof value === 'number')
    return <span className="text-neutral-100">{Number(value.toFixed(2)).toLocaleString()}</span>;
  if (typeof value === 'string') return <span className="text-neutral-100">{nameOf(value)}</span>;

  if (Array.isArray(value)) {
    if (!value.length) return <span className="text-neutral-500">none</span>;
    if (value.every(isPlain)) {
      // repeated entries collapse into one chip with a count
      const counts = new Map<string, number>();
      value.forEach((entry) => counts.set(String(entry), (counts.get(String(entry)) ?? 0) + 1));
      return (
        <span className="inline-flex flex-wrap gap-1">
          {[...counts].map(([entry, count]) => (
            <Chip key={entry}>
              {nameOf(entry)}
              {count > 1 && <span className="text-hud-accent"> ×{count}</span>}
            </Chip>
          ))}
        </span>
      );
    }
    return (
      <div className="flex flex-col gap-1">
        {value.map((entry, index) => (
          <Value key={index} value={entry} depth={depth + 1} />
        ))}
      </div>
    );
  }

  const record = value as Record<string, unknown>;
  if (isPosition(record)) {
    const { map, x, y, ...rest } = record;
    return (
      <span>
        <span className="text-neutral-100">{nameOf(map as string)}</span>{' '}
        <span className="text-neutral-400">
          ({Math.round(x as number)}, {Math.round(y as number)})
        </span>
        {Object.keys(rest).length > 0 && <Fields record={rest} depth={depth} isInline />}
      </span>
    );
  }
  if (isItemCounts(record))
    return (
      <span className="inline-flex flex-wrap gap-2">
        {Object.entries(record).map(([name, count]) => (
          <span key={name} title={nameOf(name)} className="inline-flex items-center gap-0.5">
            <span style={iconStyle(G.items[name].skin || name, 20)} />
            <span className="text-neutral-100">{Number(count).toLocaleString()}</span>
          </span>
        ))}
      </span>
    );
  return <Fields record={record} depth={depth} />;
};

/** Label: value rows; a record of plain values reads as one line */
const Fields: React.FC<{ record: Record<string, unknown>; depth: number; isInline?: boolean }> = ({
  record,
  depth,
  isInline,
}) => {
  const entries = Object.entries(record);
  if (!entries.length) return <span className="text-neutral-500">empty</span>;
  if (isInline || entries.every(([, value]) => isPlain(value)))
    return (
      <span className="inline-flex flex-wrap gap-x-3">
        {entries.map(([key, value]) => (
          <span key={key}>
            <span className="text-neutral-400">{labelOf(key)} </span>
            <Value value={value} depth={depth + 1} />
          </span>
        ))}
      </span>
    );
  return (
    <div className={`flex flex-col gap-1 ${depth ? 'pl-3 border-l border-white/10' : ''}`}>
      {entries.map(([key, value]) => (
        <div key={key}>
          <span className="text-hud-accent/80">{labelOf(key)}</span>{' '}
          <Value value={value} depth={depth + 1} />
        </div>
      ))}
    </div>
  );
};

export type TStorageTabProps = { storage: API.TStorage };

const SQUEEZE = 10;
const TITLE_MASK = `polygon(${SQUEEZE}px 0, calc(100% - ${SQUEEZE}px) 0, 100% 100%, 0 100%)`;
const CONTENT_MASK = `polygon(0 0, 100% 0, calc(100% - ${SQUEEZE}px) 100%, ${SQUEEZE}px 100%)`;

type TCardProps = { store: string; storeKey: string; value: unknown };

/** the bare keys that get their own view instead of label: value rows */
const VIEWS: Record<string, React.FC<{ value: any }>> = {
  chestSources: ({ value }) => <ChestsView parts={value} />,
  realmSightings: SightingsView,
  luckySlotTally: LuckySlotsView,
  realmPings: PingsView,
};

const Card: React.FC<TCardProps> = ({ store, storeKey, value }) => {
  const View = VIEWS[bareKey(storeKey)];
  return (
    <details open className="ui-card flex flex-col group/card">
      {/* the title narrows upward, the content downward: two trapezoids meeting full width */}
      <summary
        className="cursor-pointer list-none flex items-baseline justify-between px-5 pt-1 bg-hud-accent/15 hover:bg-hud-accent/25"
        style={{ clipPath: TITLE_MASK }}
      >
        <span className="small-caps text-body text-hud-accent">{titleOf(storeKey)}</span>
        <span className="text-caption text-neutral-500">{store}</span>
      </summary>
      <div className="px-5 pt-1 pb-2 text-caption bg-black/35" style={{ clipPath: CONTENT_MASK }}>
        {View ? <View value={value} /> : <Value value={value} />}
      </div>
    </details>
  );
};

/** the gold ledger's rows, thousands of them: the Tracer charts them */
const LEDGER_KEY = /^(death|trade|exchange|kill|upgrade)Log:/;

const isEmpty = (value: unknown) =>
  value === undefined ||
  value === null ||
  value === 'undefined' ||
  (typeof value === 'object' && !Object.keys(value as object).length);

/**
 * The stored keys as cards: per-character keys (realmBeat:Alice, chestSources:Alice:EUI) become
 * one card keyed by their head; the bank and the ledger (drawn elsewhere), empty values and run logs
 * older than 3 days are left out.
 */
const cardsOf = (storage: API.TStorage) => {
  const cards = new Map<string, TCardProps>();
  for (const [store, record] of [
    ['session', storage.session],
    ['local', storage.local],
  ] as const)
    for (const [key, raw] of Object.entries(record)) {
      const bare = bareKey(key);
      if (key === BANK_CACHE_KEY || LEDGER_KEY.test(bare)) continue;
      const value = parse(raw);
      if (isEmpty(value)) continue;
      if (bare.startsWith('cryptRun:') && Date.now() - newestTime(value) > STALE_RUN_MS) continue;
      const [head, ...rest] = bare.split(':');
      if (!rest.length) {
        cards.set(store + key, { store, storeKey: key, value });
        continue;
      }
      const id = `${store}:${head}`;
      const card = cards.get(id) ?? { store, storeKey: key.replace(bare, head), value: {} };
      (card.value as Record<string, unknown>)[rest.join(':')] = value;
      cards.set(id, card);
    }
  return [...cards.values()];
};

/**
 * What the bot scripts store, one readable card per key, grouped by what it is about.
 * Memoized: the page renders on every feed tick, the storage only changes with its poll.
 */
export const StorageTab = React.memo<TStorageTabProps>(({ storage }) => {
  const cards = cardsOf(storage);
  if (!cards.length) return <div className="italic text-neutral-500">nothing stored yet</div>;
  const sectionOf = (key: string) => SECTIONS.find(([, match]) => match(bareKey(key)))![0];
  return (
    <div className="flex flex-col gap-3">
      {SECTIONS.map(([title]) => {
        const inSection = cards
          .filter((card) => sectionOf(card.storeKey) === title)
          .sort((a, b) => titleOf(a.storeKey).localeCompare(titleOf(b.storeKey)));
        if (!inSection.length) return null;
        return (
          <section key={title} className="flex flex-col gap-1.5">
            <h3 className="small-caps text-body text-center text-neutral-400 border-b border-white/10">
              {title}
            </h3>
            {inSection.map((card) => (
              <Card key={card.store + card.storeKey} {...card} />
            ))}
          </section>
        );
      })}
    </div>
  );
});
