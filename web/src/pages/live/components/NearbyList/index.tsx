import { CaretLeft, CaretRight } from '@phosphor-icons/react';
import React, { useState } from 'react';

import { Emblem } from '@/components/Emblem';
import { ACTIVE_COLOR, isBoss } from '@/const/live';
import { useHover } from '@/hooks/useHover';
import { resolveClassColor } from '@/lib/ecu/lib/colors';
import { useThemeParts } from '@/themes';

import { TComing, useComings } from '../../hooks/useComings';
import { UnitCard } from '../UnitCard';

export type TNearbyListProps = {
  me: API.TBeat;
  /** our own characters */
  beats: Record<string, API.TBeat>;
};

const OPEN_KEY = 'live.nearbyOpen';
const MAX_PLAYERS = 99;
const MAX_MONSTERS = 99;
// a theme's way out, zzz's impact frames being the longest
const LEAVE_MS = 360;

const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

/** ZZZ's slanted level tag in front of a name */
const LevelTag: React.FC<{ level?: number; color: string }> = ({ level, color }) =>
  level ? (
    <span
      className="shrink-0 px-1.5 font-title text-xs leading-4 text-hud-ink [-webkit-text-stroke:0]"
      style={{
        background: color,
        clipPath: 'polygon(3px 0, 100% 0, calc(100% - 3px) 100%, 0 100%)',
      }}
    >
      Lv.{level}
    </span>
  ) : null;

const NameRow: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="flex items-center gap-1.5 pl-2 font-title small-caps text-sm text-neutral-100 [-webkit-text-stroke:3px_rgb(var(--hud-ink))] [paint-order:stroke_fill]">
    {children}
  </div>
);

type TRowProps = { entity: API.TEntity; coming?: TComing['kind'] };

const sighting = (isLeaving: boolean) => `sighting ${isLeaving ? 'is-leaving' : ''}`;

const PlayerRow: React.FC<TRowProps> = ({ entity, coming }) => {
  const classColor = resolveClassColor(entity.ctype);
  const [hoverAt, hoverHandlers] = useHover();
  const { NearbyVitals } = useThemeParts();
  const title = (
    <NameRow>
      {entity.ctype && <Emblem of={entity.ctype} />}
      <LevelTag level={entity.level} color={classColor} />
      <span className="truncate-outlined" style={{ color: classColor }}>
        {entity.name ?? entity.id}
      </span>
      {entity.afk === false && (
        <span
          role="img"
          aria-label="Active"
          className="shrink-0 w-2 h-2 rounded-full ring-2 ring-hud-ink"
          style={{ background: ACTIVE_COLOR }}
        />
      )}
    </NameRow>
  );
  return (
    <div
      {...hoverHandlers}
      className={`pointer-events-none flex items-end will-change-transform ${sighting(
        coming === 'left',
      )}`}
    >
      <NearbyVitals entity={entity} title={title} coming={coming} />
      {hoverAt && coming !== 'left' && (
        <UnitCard at={hoverAt} name={entity.name ?? entity.id} unit={entity} />
      )}
    </div>
  );
};

const MonsterRow: React.FC<TRowProps> = ({ entity, coming }) => {
  const name = G.monsters[entity.mtype!]?.name ?? entity.mtype;
  const isBossRow = isBoss(entity.mtype);
  const [hoverAt, hoverHandlers] = useHover();
  const { NearbyVitals } = useThemeParts();
  const title = (
    <NameRow>
      {isBossRow && <Emblem of="boss" />}
      <LevelTag level={entity.level} color={isBossRow ? 'rgb(var(--hud-hp))' : '#f4f4f4'} />
      <span className={isBossRow ? 'shrink-0 text-hud-hp' : 'truncate-outlined'}>{name}</span>
    </NameRow>
  );
  return (
    <div
      {...hoverHandlers}
      className={`pointer-events-none flex items-end will-change-transform ${sighting(
        coming === 'left',
      )}`}
    >
      <NearbyVitals entity={entity} title={title} coming={coming} />
      {hoverAt && coming !== 'left' && <UnitCard at={hoverAt} name={name} unit={entity} />}
    </div>
  );
};

// rows wrap into 2 columns, 3 on screens wide enough to keep the map's middle clear
const COLUMNS = 'grid grid-cols-2 min-[1800px]:grid-cols-3 w-max';

// each list scrolls on its own; the page column lets clicks through, so they opt back in
// (the padding keeps the first row's emblems from being cut)
const SCROLL =
  '-mt-5 pt-5 min-h-0 max-h-[32vh] pr-2 overflow-y-auto overflow-x-hidden overscroll-contain pointer-events-auto';

/** Players by party (chief's name), then by owner and level; players with no party last */
const groupByParty = (players: API.TEntity[]) => {
  const parties = new Map<string, API.TEntity[]>();
  for (const player of players) {
    const party = player.party ?? '';
    parties.set(party, [...(parties.get(party) ?? []), player]);
  }
  return [...parties.entries()]
    .sort(([a], [b]) => (!a ? 1 : !b ? -1 : a.localeCompare(b)))
    .map(
      ([party, members]) =>
        [
          party,
          members.sort(
            (a, b) =>
              (a.owner ?? '').localeCompare(b.owner ?? '') ||
              (b.level ?? 0) - (a.level ?? 0) ||
              (a.name ?? '').localeCompare(b.name ?? ''),
          ),
        ] as const,
    );
};

/** Players around the focused character by party, and the monsters that have a target */
export const NearbyList: React.FC<TNearbyListProps> = ({ me, beats }) => {
  // starts folded on phones unless the user chose otherwise
  const [isOpen, setIsOpen] = useState(
    () => (localStorage.getItem(OPEN_KEY) ?? String(innerWidth >= 768)) === 'true',
  );
  const toggleHandler = () => {
    localStorage.setItem(OPEN_KEY, String(!isOpen));
    setIsOpen(!isOpen);
  };
  const seen = me.entities.filter(
    ({ id, rip, npc, mtype, target }) => !beats[id] && !rip && !npc && (!mtype || target),
  );
  const comings = useComings(Object.fromEntries(seen.map((entity) => [entity.id, entity])), false);
  const leavers = [...comings.values()]
    .filter(({ kind, at }) => kind === 'left' && Date.now() - at < LEAVE_MS)
    .map(({ beat }) => beat);
  const comingOf = ({ id }: API.TEntity) => comings.get(id)?.kind;
  const around = [...seen, ...leavers];
  const players = groupByParty(
    around
      .filter((entity) => !entity.mtype)
      .sort((a, b) => distance(a, me) - distance(b, me))
      .slice(0, MAX_PLAYERS),
  );
  const monsters = around
    .filter((entity) => entity.mtype)
    .sort((lhs, rhs) => {
      if (lhs.max_hp === rhs.max_hp) return rhs.hp - lhs.hp;
      return rhs.max_hp - lhs.max_hp;
    })
    .slice(0, MAX_MONSTERS);
  // by which of ours they attack, the selected one's first; other people's last
  const targets = Object.keys(beats).sort(
    (a, b) => Number(beats[b] === me) - Number(beats[a] === me) || a.localeCompare(b),
  );
  const fights = new Map<string, API.TEntity[]>([...targets, ''].map((name) => [name, []]));
  for (const monster of monsters)
    fights.get(beats[monster.target!] ? monster.target! : '')!.push(monster);
  const { nearbyClassName } = useThemeParts();
  if (!players.length && !monsters.length) return null;
  const heading = (text: React.ReactNode, members: API.TEntity[]) => (
    // over the art and heads of the row below
    <div
      className={`${sighting(
        members.every((entity) => comingOf(entity) === 'left'),
      )} relative z-[1] mt-2.5 mb-1.5 pl-2 font-title small-caps text-sm text-neutral-300 [-webkit-text-stroke:3px_rgb(var(--hud-ink))] [paint-order:stroke_fill]`}
    >
      {text}
    </div>
  );
  return (
    <div className="min-h-0 flex flex-col items-start gap-1 mt-2">
      <button
        type="button"
        onClick={toggleHandler}
        aria-expanded={isOpen}
        className="ui-button is-loose pointer-events-auto shrink-0 flex items-center gap-1.5 h-9 px-2 bg-hud-panel/80 font-title small-caps text-sm text-hud-accent"
      >
        {isOpen ? <CaretLeft weight="bold" /> : <CaretRight weight="bold" />}
        Nearby · {seen.length}
      </button>
      {/* a drawer: slides off the left edge; zoomed down on phones so both columns fit */}
      <div
        className={`min-h-0 flex flex-col items-start gap-1 transition-all duration-300 max-md:[zoom:0.75] ${
          isOpen ? '' : 'invisible -translate-x-[calc(100%+12px)]'
        }`}
      >
        <div className={SCROLL}>
          {players.map(([party, members]) => (
            <React.Fragment key={party || '-'}>
              {heading(party ? `Party · ${party}` : 'No party', members)}
              <div className={`${COLUMNS} ${nearbyClassName}`}>
                {members.map((entity) => (
                  <PlayerRow key={entity.id} entity={entity} coming={comingOf(entity)} />
                ))}
              </div>
            </React.Fragment>
          ))}
        </div>
        <div className={SCROLL}>
          {[...fights].map(
            ([target, attackers]) =>
              attackers.length > 0 && (
                <React.Fragment key={target || '-'}>
                  {heading(
                    <>
                      Fighting
                      {target && (
                        <span style={{ color: resolveClassColor(beats[target].ctype) }}>
                          {` → ${target}`}
                        </span>
                      )}
                    </>,
                    attackers,
                  )}
                  <div className={`${COLUMNS} ${nearbyClassName}`}>
                    {attackers.map((entity) => (
                      <MonsterRow key={entity.id} entity={entity} coming={comingOf(entity)} />
                    ))}
                  </div>
                </React.Fragment>
              ),
          )}
        </div>
      </div>
    </div>
  );
};
