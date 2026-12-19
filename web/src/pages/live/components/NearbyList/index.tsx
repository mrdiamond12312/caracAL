import { CaretLeft, CaretRight } from '@phosphor-icons/react';
import React, { useState } from 'react';

import { StaggerBar } from '@/components/StaggerBar';
import { resolveClassColor } from '@/lib/ecu/lib/colors';

import { CLASS_ICON } from '../CharacterHud';
import { MonsterPortrait, Portrait } from '../Portrait';

export type TNearbyListProps = {
  me: API.TBeat;
  ownNames: string[];
};

const OPEN_KEY = 'live.nearbyOpen';
const MAX_PLAYERS = 99;
const MAX_MONSTERS = 99;

const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

/** the HUD card's bars at three quarters */
const SMALL = { width: 'w-[168px]', hp: 'h-[15px]', mp: 'h-3', cut: 4.5, taper: 6 };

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

const PlayerRow: React.FC<{ entity: API.TEntity }> = ({ entity }) => {
  const ClassIcon = entity.ctype ? CLASS_ICON[entity.ctype] : undefined;
  const classColor = resolveClassColor(entity.ctype);
  return (
    <div className="flex items-end">
      <Portrait
        skin={entity.skin}
        cx={entity.cx ?? {}}
        isDead={entity.rip}
        className="w-[63px] h-[63px]"
      />
      <div className={`-ml-2 flex flex-col gap-0.5 pb-1.5 -rotate-2 origin-left ${SMALL.width}`}>
        <NameRow>
          <LevelTag level={entity.level} color={classColor} />
          {ClassIcon && (
            <ClassIcon weight="fill" size={12} className="shrink-0" color={classColor} />
          )}
          <span className="truncate" style={{ color: classColor }}>
            {entity.name ?? entity.id}
          </span>
        </NameRow>
        <StaggerBar
          value={entity.hp}
          max={entity.max_hp}
          color="bg-hud-hp-fill"
          className={SMALL.hp}
          cutBottom={SMALL.cut}
          taperTop={SMALL.taper}
        />
        {entity.max_mp ? (
          <StaggerBar
            value={entity.mp ?? 0}
            max={entity.max_mp}
            color="bg-hud-mp"
            className={`${SMALL.mp} w-3/4 -mt-[4px]`}
            cutBottom={SMALL.cut}
            taperBottom={SMALL.taper - 2}
          />
        ) : null}
      </div>
    </div>
  );
};

const MonsterRow: React.FC<{ entity: API.TEntity; ownNames: string[] }> = ({
  entity,
  ownNames,
}) => {
  const target = entity.target && ownNames.includes(entity.target) ? entity.target : undefined;
  return (
    <div className="flex items-end">
      <div className="flex items-end justify-center w-[63px] h-[48px]">
        <MonsterPortrait mtype={entity.mtype!} className="max-w-[44px] max-h-[44px]" />
      </div>
      <div className={`-ml-2 flex flex-col gap-0.5 pb-1.5 -rotate-2 origin-left ${SMALL.width}`}>
        <NameRow>
          <LevelTag level={entity.level} color="#f4f4f4" />
          <span className="truncate">{G.monsters[entity.mtype!]?.name ?? entity.mtype}</span>
          {target && <span className="ml-auto shrink-0 text-hud-hp">→ {target}</span>}
        </NameRow>
        <StaggerBar
          value={entity.hp}
          max={entity.max_hp}
          color="bg-hud-hp"
          className={SMALL.hp}
          cutBottom={SMALL.cut}
          taperTop={SMALL.taper}
        />
      </div>
    </div>
  );
};

// rows wrap into 2 columns, 3 on screens wide enough to keep the map's middle clear
const COLUMNS = 'grid grid-cols-2 min-[1800px]:grid-cols-3 pb-4 gap-x-1 md:gap-x-3 gap-y-1 w-max';

// each list scrolls on its own; the page column lets clicks through, so they opt back in
const SCROLL =
  'min-h-0 max-h-[32vh] pr-2 overflow-y-auto overflow-x-hidden overscroll-contain pointer-events-auto';

/** Players by party (chief's name), then by owner and level; players with no party last */
const groupByParty = (players: API.TEntity[]) => {
  const parties = new Map<string, API.TEntity[]>();
  for (const player of players) {
    const party = player.party ?? '';
    parties.set(party, [...(parties.get(party) ?? []), player]);
  }
  return [...parties.entries()]
    .sort(([a], [b]) => (!a ? 1 : !b ? -1 : a.localeCompare(b)))
    .map(([party, members]) => [
      party,
      members.sort(
        (a, b) =>
          (a.owner ?? '').localeCompare(b.owner ?? '') ||
          (b.level ?? 0) - (a.level ?? 0) ||
          (a.name ?? '').localeCompare(b.name ?? ''),
      ),
    ] as const);
};

/** Players around the focused character by party, and the monsters that have a target */
export const NearbyList: React.FC<TNearbyListProps> = ({ me, ownNames }) => {
  // starts folded on phones unless the user chose otherwise
  const [isOpen, setIsOpen] = useState(
    () => (localStorage.getItem(OPEN_KEY) ?? String(innerWidth >= 768)) === 'true',
  );
  const toggleHandler = () => {
    localStorage.setItem(OPEN_KEY, String(!isOpen));
    setIsOpen(!isOpen);
  };
  const around = me.entities.filter((entity) => !ownNames.includes(entity.id) && !entity.rip && !entity.npc);
  const players = groupByParty(
    around
      .filter((entity) => !entity.mtype)
      .sort((a, b) => distance(a, me) - distance(b, me))
      .slice(0, MAX_PLAYERS),
  );
  const monsters = around
    .filter((entity) => entity.mtype && entity.target)
    .sort((lhs, rhs) => {
      if (lhs.max_hp === rhs.max_hp) return rhs.hp - lhs.hp;
      return rhs.max_hp - lhs.max_hp;
    })
    .slice(0, MAX_MONSTERS);
  if (!players.length && !monsters.length) return null;
  const heading = (text: string) => (
    <div className="pl-2 font-title small-caps text-sm text-neutral-300 [-webkit-text-stroke:3px_rgb(var(--hud-ink))] [paint-order:stroke_fill]">
      {text}
    </div>
  );
  return (
    <div className="min-h-0 flex flex-col items-start gap-1 mt-2">
      <button
        type="button"
        onClick={toggleHandler}
        aria-expanded={isOpen}
        className="pointer-events-auto shrink-0 flex items-center gap-1.5 h-9 px-2 bg-hud-panel/80 font-title small-caps text-sm text-hud-accent"
      >
        {isOpen ? <CaretLeft weight="bold" /> : <CaretRight weight="bold" />}
        Nearby · {players.reduce((sum, [, members]) => sum + members.length, monsters.length)}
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
              {heading(party ? `Party · ${party}` : 'No party')}
              <div className={COLUMNS}>
                {members.map((entity) => (
                  <PlayerRow key={entity.id} entity={entity} />
                ))}
              </div>
            </React.Fragment>
          ))}
        </div>
        {monsters.length > 0 && heading('Fighting')}
        <div className={`${COLUMNS} ${SCROLL}`}>
          {monsters.map((entity) => (
            <MonsterRow key={entity.id} entity={entity} ownNames={ownNames} />
          ))}
        </div>
      </div>
    </div>
  );
};
