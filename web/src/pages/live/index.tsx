import { CaretLeft, CaretRight } from '@phosphor-icons/react';
import React, { useState } from 'react';

import { VIEW } from '@/const/live';
import { THEMES, TTheme } from '@/const/theme';
import { useLiveFeed } from '@/hooks/useLiveFeed';
import { usePing } from '@/hooks/usePing';
import { useRollingDps } from '@/hooks/useRollingDps';
import { useStorage } from '@/hooks/useStorage';
import { useTheme } from '@/hooks/useTheme';

import { CharacterHud, PendingHud } from './components/CharacterHud';
import { InfoPanel } from './components/InfoPanel';
import { StatsPanel } from './components/StatsPanel';
import { LogFeed } from './components/LogFeed';
import { LogModal } from './components/LogModal';
import { MapCanvas } from './components/MapCanvas';
import { NearbyList } from './components/NearbyList';
import { parse } from './components/StorageTab/helpers/format';
import { useFocus } from './hooks/useFocus';

const SIDEBAR_KEY = 'live.sidebarOpen';
// party_plan's own cutoff (REALM_BEAT_STALE_MS)
const REALM_STALE_MS = 30_000;

/** The server a character last reported, e.g. USIII; undefined when its report is stale */
const realmOf = (storage: API.TStorage, name: string): string | undefined => {
  const saved = parse(storage.local[`cstore_realmBeat:${name}`]);
  return saved && Date.now() - saved.at < REALM_STALE_MS ? saved.realm : undefined;
};

const LivePage: React.FC = () => {
  const { feed, feedRef, isConnected } = useLiveFeed();
  const storage = useStorage();
  const ping = usePing();
  const rollingDps = useRollingDps(feed.hits);
  const { theme, themeHandler } = useTheme();
  const names = Object.keys(feed.beats).sort();
  const { focus, pinned, selectHandler } = useFocus(names);
  // every character caracAL runs, grouped by party leader; no party (or not in yet) comes last
  const rosterNames = [...new Set([...feed.roster.map((entry) => entry.name), ...names])];
  const parties = new Map<string, string[]>();
  for (const name of rosterNames) {
    const party = feed.beats[name]?.party ?? '';
    parties.set(party, [...(parties.get(party) ?? []), name]);
  }
  const groups = [...parties.entries()]
    .sort(([a], [b]) => (!a ? 1 : !b ? -1 : a.localeCompare(b)))
    .map(([party, members]) => {
      // the leader heads its party
      members.sort((a, b) => Number(b === party) - Number(a === party) || a.localeCompare(b));
      return [party, members] as const;
    });
  const beat = focus ? feed.beats[focus] : undefined;
  const [view, setView] = useState(VIEW.map);
  const [isLogOpen, setIsLogOpen] = useState(false);
  // the right sidebar starts folded on narrow screens unless the user chose otherwise
  const [isSidebarOpen, setIsSidebarOpen] = useState(
    () => (localStorage.getItem(SIDEBAR_KEY) ?? String(innerWidth >= 1280)) === 'true',
  );
  const sidebarHandler = () => {
    localStorage.setItem(SIDEBAR_KEY, String(!isSidebarOpen));
    setIsSidebarOpen(!isSidebarOpen);
  };

  return (
    <div className="fixed inset-0 overflow-hidden select-none font-sans">
      <MapCanvas feedRef={feedRef} focus={focus} />

      <div className="absolute top-3 bottom-14 left-3 flex flex-col gap-2 pointer-events-none">
        {groups.map(([party, members]) => (
          <div key={party || '-'} className="shrink-0 flex flex-col gap-2">
            <div className="pl-2 font-title small-caps text-sm text-hud-accent [-webkit-text-stroke:3px_rgb(var(--hud-ink))] [paint-order:stroke_fill]">
              {party ? `Party · ${party}` : 'No party'}
            </div>
            {members.map((name) =>
              feed.beats[name] ? (
                <CharacterHud
                  key={name}
                  name={name}
                  beat={feed.beats[name]}
                  realm={realmOf(storage, name)}
                  isFocused={name === focus}
                  isPinned={name === pinned}
                  showGear={view === VIEW.gear}
                  onSelect={selectHandler}
                />
              ) : (
                <PendingHud
                  key={name}
                  name={name}
                  connected={!!feed.roster.find((entry) => entry.name === name)?.connected}
                />
              ),
            )}
          </div>
        ))}
        {beat && <NearbyList me={beat} ownNames={names} />}
        {!rosterNames.length && (
          <div className="italic text-neutral-400">
            {isConnected ? 'waiting for characters…' : 'connecting to caracAL…'}
          </div>
        )}
      </div>

      {/* slides off the right edge; kept mounted so tabs and graphs keep their state */}
      <div
        className={`absolute top-3 right-3 bottom-3 w-[440px] max-w-[calc(100vw-56px)] flex flex-col gap-2 pointer-events-none transition-transform duration-300 ${
          isSidebarOpen ? '' : 'translate-x-[calc(100%+12px)]'
        }`}
      >
        <button
          type="button"
          onClick={sidebarHandler}
          title={isSidebarOpen ? 'Hide the side panels' : 'Show the side panels'}
          aria-label={isSidebarOpen ? 'Hide the side panels' : 'Show the side panels'}
          className="pointer-events-auto absolute top-1/2 -left-7 -translate-y-1/2 flex items-center justify-center w-7 h-14 bg-hud-panel/80 text-hud-accent hover:bg-hud-accent hover:text-hud-ink"
        >
          {isSidebarOpen ? <CaretRight weight="bold" /> : <CaretLeft weight="bold" />}
        </button>
        <LogFeed
          name={focus}
          lines={(focus && feed.logs[focus]) || []}
          onZoom={() => setIsLogOpen(true)}
        />
        <InfoPanel beat={beat} storage={storage} />
        <StatsPanel beats={feed.beats} rollingDps={rollingDps} />
      </div>

      <div className="absolute bottom-3 left-3 flex items-center gap-3 px-2 py-1 bg-hud-panel/80 font-title text-base small-caps text-neutral-300">
        <div className="flex">
          {Object.values(VIEW).map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setView(name)}
              className={`px-2 small-caps ${
                view === name ? 'bg-hud-accent text-hud-ink' : 'text-neutral-300 hover:text-white'
              }`}
            >
              {name}
            </button>
          ))}
        </div>
        <select
          value={theme}
          onChange={(event) => themeHandler(event.target.value as TTheme)}
          className="bg-hud-panel/80 text-hud-accent small-caps outline-none"
        >
          {THEMES.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <span title="browser → dashboard round trip" className="text-neutral-400">
          {ping === undefined ? 'offline' : `${ping}ms`}
        </span>
        {beat && (
          <span>
            {G.maps[beat.map]?.name ?? beat.map} · {Math.round(beat.x)}, {Math.round(beat.y)}
            {beat.current_status && (
              <span className="text-neutral-500"> · {beat.current_status}</span>
            )}
          </span>
        )}
      </div>
      {isLogOpen && <LogModal onClose={() => setIsLogOpen(false)} />}
    </div>
  );
};

export default LivePage;
