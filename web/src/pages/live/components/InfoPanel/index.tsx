import React, { useState } from 'react';

import { BANK_CACHE_KEY } from '@/const/live';

import { EquipmentGrid, ItemGrid } from '../ItemGrid';
import { CharacterDoll } from '../Portrait';
import { StorageTab } from '../StorageTab';

export type TInfoPanelProps = {
  /** whose beat it is */
  name?: string;
  beat?: API.TBeat;
  storage: API.TStorage;
};

enum TAB {
  character = 'Character',
  bank = 'Bank',
  storage = 'Storage',
}

const parse = (raw?: string) => {
  try {
    return raw === undefined ? undefined : JSON.parse(raw);
  } catch {
    return raw;
  }
};

const Empty: React.FC<{ text: string }> = ({ text }) => (
  <div className="italic text-neutral-500">{text}</div>
);

const BankTab: React.FC<{ storage: API.TStorage }> = ({ storage }) => {
  const [query, setQuery] = useState('');
  const bank = parse(storage.local[BANK_CACHE_KEY] ?? storage.session[BANK_CACHE_KEY]);
  if (!bank || typeof bank !== 'object') return <Empty text="no bankCache stored yet" />;
  const packs = Object.keys(bank)
    .filter((key) => key.startsWith('items') && Array.isArray(bank[key]))
    .sort((a, b) => Number(a.slice(5)) - Number(b.slice(5)));
  const needle = query.trim().toLowerCase();
  // the item's id or its game name, either one
  const isMatch = needle
    ? (item: NonNullable<API.TItem>) =>
        item.name.toLowerCase().includes(needle) ||
        String(G.items[item.name]?.name ?? '')
          .toLowerCase()
          .includes(needle)
    : undefined;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="search by item id or name"
          className="ui-input flex-1 min-w-0 px-2 py-0.5 bg-black/50 border border-neutral-600 text-body text-neutral-100 outline-none focus:border-hud-accent"
        />
        {bank.gold !== undefined && (
          <span className="ui-gold shrink-0 text-hud-accent">
            {Number(bank.gold).toLocaleString()} gold
          </span>
        )}
      </div>
      {packs.map((pack) => {
        if (isMatch && !bank[pack].some((item: API.TItem) => item && isMatch(item))) return null;
        return (
          <div key={pack}>
            <div className="small-caps text-caption text-neutral-400">{pack}</div>
            <ItemGrid items={bank[pack]} isMatch={isMatch} />
          </div>
        );
      })}
    </div>
  );
};

/** The character tab (doll, equipment, inventory) follows the beat, bank and storage the bots' set() calls */
export const InfoPanel: React.FC<TInfoPanelProps> = ({ name: character, beat, storage }) => {
  const [tab, setTab] = useState(TAB.character);
  return (
    <div
      // the character tab has its class art
      data-mark={tab === TAB.character ? undefined : tab}
      className="ui-panel isolate pointer-events-auto flex flex-col flex-1 min-h-0 font-title text-base bg-hud-panel/80 backdrop-blur-sm border-r-4 border-hud-accent"
    >
      <div className="ui-tabs flex">
        {Object.values(TAB).map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={tab === name}
            onClick={() => setTab(name)}
            className={`ui-button flex-1 py-1 font-title text-base small-caps ${
              tab === name ? 'bg-hud-accent text-hud-ink' : 'text-neutral-300 hover:text-white'
            }`}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="p-2 overflow-auto">
        {tab === TAB.character &&
          (beat ? (
            <>
              <div className="flex items-center mb-2">
                <div className="relative flex-1 flex justify-center">
                  {/* fades out by itself, under the equipment and inventory too */}
                  <img
                    src={`/emblems/${beat.ctype}.webp`}
                    alt=""
                    className="absolute -z-10 max-w-none w-[272px] h-[272px] left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-60"
                  />
                  <CharacterDoll
                    beat={beat}
                    className="shrink-0 w-[216px] h-[216px] -mx-9 -my-3 -translate-y-3"
                  />
                </div>
                {/* another character's items are no swap */}
                <EquipmentGrid key={character} slots={beat.slots} />
              </div>
              <div className="ui-gold w-max mb-1 font-bold text-hud-accent">
                {beat.gold.toLocaleString()} gold
              </div>
              <ItemGrid key={character} items={beat.items} />
            </>
          ) : (
            <Empty text="no character" />
          ))}
        {tab === TAB.bank && <BankTab storage={storage} />}
        {tab === TAB.storage && <StorageTab storage={storage} />}
      </div>
    </div>
  );
};
