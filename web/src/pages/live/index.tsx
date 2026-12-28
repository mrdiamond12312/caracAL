import { CaretLeft, CaretRight, ChartBar } from '@phosphor-icons/react';
import React, { useCallback, useRef, useState } from 'react';

import { VIEW } from '@/const/live';
import { useLiveFeed } from '@/hooks/useLiveFeed';
import { usePing } from '@/hooks/usePing';
import { useRollingDps } from '@/hooks/useRollingDps';
import { useStorage } from '@/hooks/useStorage';
import { useSavedFlag } from '@/hooks/useSavedFlag';
import { useTheme } from '@/hooks/useTheme';
import { ThemeContext } from '@/themes';

import { BossBars } from './components/BossBars';
import { InfoPanel } from './components/InfoPanel';
import { StatsPanel } from './components/StatsPanel';
import { LogFeed } from './components/LogFeed';
import { LogModal } from './components/LogModal';
import { MapCanvas } from './components/MapCanvas';
import { NearbyList } from './components/NearbyList';
import { PartyGroup } from './components/PartyGroup';
import { SettingsMenu } from './components/SettingsMenu';
import { parse } from './components/StorageTab/helpers/format';
import { TracerModal } from './components/TracerModal';
import { useComings } from './hooks/useComings';
import { useFocus } from './hooks/useFocus';

const SIDEBAR_KEY = 'live.sidebarOpen';
// party_plan's own cutoff (REALM_BEAT_STALE_MS)
const REALM_STALE_MS = 30_000;

/** The server a character last reported, e.g. USIII; undefined when its report is stale */
const realmOf = (storage: API.TStorage, name: string): string | undefined => {
  const saved = parse(storage.local[`cstore_realmBeat:${name}`]);
  return saved && Date.now() - saved.at < REALM_STALE_MS ? saved.realm : undefined;
};

type TToggleProps = { label: string; title: string; isOn: boolean; toggleHandler: () => void };

const Toggle: React.FC<TToggleProps> = ({ label, title, isOn, toggleHandler }) => (
  <button
    type="button"
    aria-pressed={isOn}
    title={title}
    onClick={toggleHandler}
    className={`ui-button shrink-0 px-2 small-caps ${
      isOn ? 'bg-hud-accent text-hud-ink' : 'text-neutral-300 hover:text-white'
    }`}
  >
    {label}
  </button>
);

const LivePage: React.FC = () => {
  const { feed, feedRef, isConnected } = useLiveFeed();
  const storage = useStorage();
  const ping = usePing();
  const rollingDps = useRollingDps(feed.hits);
  const themeSettings = useTheme();
  const lowPerformance = useSavedFlag('caracal-live-low-performance', 'data-low-performance');
  const smallCaps = useSavedFlag('caracal-live-small-caps', 'data-small-caps', true);
  const eyeCandy = useSavedFlag('caracal-live-eye-candy', 'data-eye-candy', true);
  const freeCamera = useSavedFlag('caracal-live-free-camera');
  const names = Object.keys(feed.beats).sort();
  const { focus, pinned, selectHandler } = useFocus(names, freeCamera.isOn);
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
  // before the first feed the page says it is connecting
  const isOffline = !isConnected && rosterNames.length > 0;
  const comings = useComings(feed.beats, isOffline || !rosterNames.length);
  const bossBarsRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState(VIEW.map);
  const [isLogOpen, setIsLogOpen] = useState(false);
  const [isTracerOpen, setIsTracerOpen] = useState(false);
  const closeTracerHandler = useCallback(() => setIsTracerOpen(false), []);
  // the right sidebar starts folded on narrow screens unless the user chose otherwise
  const [isSidebarOpen, setIsSidebarOpen] = useState(
    () => (localStorage.getItem(SIDEBAR_KEY) ?? String(innerWidth >= 1280)) === 'true',
  );
  const sidebarHandler = () => {
    localStorage.setItem(SIDEBAR_KEY, String(!isSidebarOpen));
    setIsSidebarOpen(!isSidebarOpen);
  };

  return (
    <ThemeContext.Provider value={themeSettings.theme}>
      <div
        data-offline={isOffline || undefined}
        className="fixed inset-0 overflow-hidden select-none font-sans"
      >
        <MapCanvas
          feedRef={feedRef}
          focus={focus}
          isFreeCamera={freeCamera.isOn}
          bossBarsRef={bossBarsRef}
        />
        <BossBars
          ref={bossBarsRef}
          entities={beat?.entities ?? []}
          own={Object.entries(feed.beats)
            .filter(([, { in: instance }]) => instance === beat?.in)
            .map(([name, { ctype }]) => ({ name, ctype }))}
        />

        <div className="absolute top-3 bottom-14 left-3 flex flex-col gap-2 pointer-events-none">
          {groups.map(([party, members]) => (
            <PartyGroup
              key={party || '-'}
              party={party}
              members={members}
              beats={feed.beats}
              isOffline={isOffline}
              comings={comings}
              connectedNames={feed.roster
                .filter((entry) => entry.connected)
                .map((entry) => entry.name)}
              focus={focus}
              pinned={pinned}
              showGear={view === VIEW.gear}
              realmOf={(name) => realmOf(storage, name)}
              onSelect={selectHandler}
            />
          ))}
          {beat && <NearbyList key={`${focus}:${beat.in}`} me={beat} beats={feed.beats} />}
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
            className="ui-handle pointer-events-auto absolute top-1/2 -left-7 -translate-y-1/2 flex items-center justify-center w-7 h-14 bg-hud-panel/80 text-hud-accent hover:bg-hud-accent hover:text-hud-ink"
          >
            {isSidebarOpen ? <CaretRight weight="bold" /> : <CaretLeft weight="bold" />}
          </button>
          <LogFeed
            name={focus}
            lines={(focus && feed.logs[focus]) || []}
            onZoom={() => setIsLogOpen(true)}
          />
          <InfoPanel name={focus} beat={beat} storage={storage} />
          <button
            type="button"
            onClick={() => setIsTracerOpen(true)}
            title="Where the gold goes, and how well the bots loot, kill and tank"
            className="ui-panel tracer-button group pointer-events-auto shrink-0 flex items-center gap-3 px-3 py-2 bg-hud-panel/80 backdrop-blur-sm border-r-4 border-hud-accent font-title small-caps text-left"
          >
            <ChartBar
              size={32}
              weight="fill"
              className="text-hud-accent group-hover:text-hud-ink"
            />
            <span className="text-title text-white group-hover:text-hud-ink">Tracer</span>
            <span className="text-body text-neutral-400 group-hover:text-hud-ink">
              gold · efficiency
            </span>
            <CaretRight
              size={24}
              weight="bold"
              className="ml-auto text-hud-accent transition-transform group-hover:translate-x-1 group-hover:text-hud-ink"
            />
          </button>
          <StatsPanel beats={feed.beats} rollingDps={rollingDps} focus={focus} />
        </div>

        <div className="ui-bar absolute bottom-3 left-3 flex items-center gap-3 px-2 py-1 bg-hud-panel/80 font-title text-base small-caps text-neutral-300">
          <Toggle
            label="Free cam"
            title="Drag the map to look around instead of following the selected character; click a character to jump to it"
            {...freeCamera}
          />
          <SettingsMenu
            view={view}
            viewHandler={setView}
            smallCaps={smallCaps}
            eyeCandy={eyeCandy}
            lowPerformance={lowPerformance}
            {...themeSettings}
          />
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
        {isTracerOpen && (
          <TracerModal storage={storage} feedRef={feedRef} onClose={closeTracerHandler} />
        )}
      </div>
    </ThemeContext.Provider>
  );
};

export default LivePage;
