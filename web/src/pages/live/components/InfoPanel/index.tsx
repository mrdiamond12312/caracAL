import React, { useState } from 'react';

import { BANK_CACHE_KEY } from '@/const/live';

import { EquipmentGrid, ItemGrid } from '../ItemGrid';
import { CharacterDoll } from '../Portrait';
import { StorageTab } from '../StorageTab';

export type TInfoPanelProps = {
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
  const bank = parse(storage.local[BANK_CACHE_KEY] ?? storage.session[BANK_CACHE_KEY]);
  if (!bank || typeof bank !== 'object') return <Empty text="no bankCache stored yet" />;
  const packs = Object.keys(bank)
    .filter((key) => key.startsWith('items') && Array.isArray(bank[key]))
    .sort((a, b) => Number(a.slice(5)) - Number(b.slice(5)));
  return (
    <div className="flex flex-col gap-2">
      {bank.gold !== undefined && (
        <div className="font-bold text-hud-accent">{Number(bank.gold).toLocaleString()} gold</div>
      )}
      {packs.map((pack) => (
        <div key={pack}>
          <div className="small-caps text-neutral-400">{pack}</div>
          <ItemGrid items={bank[pack]} />
        </div>
      ))}
    </div>
  );
};

/** The character tab (doll, equipment, inventory) follows the beat, bank and storage the bots' set() calls */
export const InfoPanel: React.FC<TInfoPanelProps> = ({ beat, storage }) => {
  const [tab, setTab] = useState(TAB.character);
  return (
    <div className="pointer-events-auto flex flex-col flex-1 min-h-0 font-title text-base bg-hud-panel/80 backdrop-blur-sm border-r-4 border-hud-accent">
      <div className="flex">
        {Object.values(TAB).map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => setTab(name)}
            className={`flex-1 py-1 font-title text-base small-caps ${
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
              <div className="flex items-center justify-center gap-4 mb-2">
                <CharacterDoll beat={beat} className="w-[144px] h-[192px]" />
                <EquipmentGrid slots={beat.slots} />
              </div>
              <div className="mb-1 font-bold text-hud-accent">
                {beat.gold.toLocaleString()} gold
              </div>
              <ItemGrid items={beat.items} />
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
