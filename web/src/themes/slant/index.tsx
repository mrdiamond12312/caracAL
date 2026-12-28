import { Question, Skull } from '@phosphor-icons/react';
import React from 'react';

import { callCostTone, CC_LIMIT, isBoss } from '@/const/live';
import { MonsterPortrait, Portrait } from '@/pages/live/components/Portrait';

import {
  TBossVitalsProps,
  TCharacterVitalsProps,
  TNearbyVitalsProps,
  TPendingVitalsProps,
  TThemeParts,
} from '../types';
import { StaggerBar } from './StaggerBar';
import './styles.css';

const HP_CUT = 6;
// HP's top edge pinches this much at the portrait end
const HP_TAPER = 8;
const BAR_WIDTH = { focused: 320, idle: 256 };
const MP_CUT = 5;
const MP_TAPER = 6;

/** the HUD card's bars at three quarters */
const SMALL = { width: 'w-[168px]', hp: 'h-[15px]', mp: 'h-3', cut: 4.5, taper: 6 };

/** Zenless-style status card: portrait left, class + level above one HP/MP trapezium */
const CharacterVitals: React.FC<TCharacterVitalsProps> = ({ beat, realm, isFocused, title }) => (
  <div className="flex items-end">
    <Portrait
      skin={beat.skin}
      cx={beat.cx}
      isDead={beat.rip}
      isOutlined={isFocused}
      className="pointer-events-auto relative z-[1] w-[84px] h-[84px]"
    />
    <div
      className={`pointer-events-auto -ml-3 flex flex-col gap-1 pb-2 -rotate-2 origin-left transition-[width] duration-300 ${
        isFocused ? 'w-80' : 'w-64'
      }`}
    >
      <div
        // the taper adds its own slope to the column's tilt, the text follows the bar's top edge
        style={{
          transform: `rotate(-${
            (Math.atan2(HP_TAPER, isFocused ? BAR_WIDTH.focused : BAR_WIDTH.idle) * 180) / Math.PI
          }deg)`,
        }}
        className={`flex items-center gap-1.5 pl-3 -mb-0.5 origin-bottom-left transition-transform duration-300 font-title small-caps text-neutral-100 text-base [-webkit-text-stroke:3px_rgb(var(--hud-ink))] [paint-order:stroke_fill]`}
      >
        {title}
        <span className="ml-auto shrink-0 text-sm text-neutral-400">
          {realm && <span className="text-hud-accent">{realm} · </span>}
          {`${Math.round(beat.ping)}ms`}
        </span>
      </div>
      {/* Deadlock-style: the whole column leans as one piece */}
      <div className="relative text-sm">
        <StaggerBar
          value={beat.hp}
          max={beat.max_hp}
          color="bg-hud-hp-fill"
          glow="rgb(var(--hud-hp-glow))"
          className="h-5"
          cutBottom={HP_CUT}
          taperTop={HP_TAPER}
          segments={10}
          shimmer={isFocused}
          isOutlined={isFocused}
          label={
            beat.rip ? (
              <Skull weight="fill" className="text-hud-hp" />
            ) : (
              isFocused && `${beat.hp}/${beat.max_hp}`
            )
          }
        />
        {/* MP takes 65%, level and xp sit in the space it leaves under HP */}
        <div className="flex items-center gap-1.5 -mt-[2px]">
          <StaggerBar
            value={beat.mp}
            max={beat.max_mp}
            color="bg-hud-mp"
            className="h-4 w-[65%] shrink-0"
            cutBottom={MP_CUT}
            taperBottom={MP_TAPER}
            shimmer={isFocused}
            isOutlined={isFocused}
            label={isFocused && `${beat.mp}/${beat.max_mp}`}
          />
          <div className="flex items-baseline gap-1 min-w-0 font-title small-caps leading-none whitespace-nowrap [-webkit-text-stroke:3px_rgb(var(--hud-ink))] [paint-order:stroke_fill]">
            <span className="text-hud-accent">Lv {beat.level}</span>
            <span className="text-neutral-400">{`${((100 * beat.xp) / beat.max_xp).toFixed(
              1,
            )}%`}</span>
          </div>
        </div>
        {/* call cost goes on from MP: its top edge turned onto MP's bottom, its end where MP's stops */}
        <div
          className="flex items-start gap-1.5 -mt-[2px] origin-[65%_0]"
          style={{
            transform: `rotate(${
              (Math.atan2(MP_TAPER, 0.65 * (isFocused ? BAR_WIDTH.focused : BAR_WIDTH.idle)) *
                180) /
              Math.PI
            }deg)`,
          }}
        >
          <div className="shrink-0" style={{ width: `calc(65% - ${MP_CUT}px)` }}>
            <StaggerBar
              value={beat.cc}
              max={CC_LIMIT}
              color={callCostTone(beat.cc)[0]}
              className={isFocused ? 'h-3' : 'h-2.5'}
              cutBottom={3}
              taperBottom={2}
              isOutlined={isFocused}
            />
          </div>
          <span
            className={`font-title small-caps text-xs leading-none whitespace-nowrap -skew-x-[17deg] [-webkit-text-stroke:3px_rgb(var(--hud-ink))] [paint-order:stroke_fill] ${
              callCostTone(beat.cc)[1]
            }`}
          >
            CC{isFocused && ` ${Math.round(beat.cc)}`}
          </span>
        </div>
      </div>
    </div>
  </div>
);

const PendingVitals: React.FC<TPendingVitalsProps> = ({ name, connected }) => (
  <div className="flex items-center gap-2 pl-6 h-8 font-title small-caps text-base text-neutral-500 [-webkit-text-stroke:3px_rgb(var(--hud-ink))] [paint-order:stroke_fill]">
    <Question weight="bold" size={14} className="shrink-0" />
    <span>{name}</span>
    <span className="text-neutral-600">{connected ? 'connecting…' : 'logging in…'}</span>
  </div>
);

const PlayerVitals: React.FC<TNearbyVitalsProps> = ({ entity, title }) => (
  <>
    <Portrait
      skin={entity.skin}
      cx={entity.cx ?? {}}
      isDead={entity.rip}
      className="pointer-events-auto relative z-[1] w-[63px] h-[63px]"
    />
    <div
      className={`pointer-events-auto -ml-2 flex flex-col gap-0.5 pb-1.5 -rotate-2 origin-left ${SMALL.width}`}
    >
      {title}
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
  </>
);

const MonsterVitals: React.FC<TNearbyVitalsProps> = ({ entity, title }) => {
  const isBossRow = isBoss(entity.mtype);
  const portrait = (
    <MonsterPortrait
      mtype={entity.mtype!}
      className={`max-w-[44px] max-h-[44px] ${
        isBossRow ? '[filter:drop-shadow(0_0_4px_rgb(var(--hud-hp)))]' : ''
      }`}
    />
  );
  return (
    <>
      <div className="pointer-events-auto relative z-[1] flex items-end justify-center w-[63px] h-[48px]">
        {portrait}
      </div>
      <div
        className={`pointer-events-auto -ml-2 flex flex-col gap-0.5 pb-1.5 -rotate-2 origin-left ${SMALL.width}`}
      >
        {title}
        <StaggerBar
          value={entity.hp}
          max={entity.max_hp}
          color="bg-hud-hp"
          glow={isBossRow ? 'rgb(var(--hud-hp))' : undefined}
          className={SMALL.hp}
          cutBottom={SMALL.cut}
          taperTop={SMALL.taper}
        />
      </div>
    </>
  );
};

const NearbyVitals: React.FC<TNearbyVitalsProps> = (props) =>
  props.entity.mtype ? <MonsterVitals {...props} /> : <PlayerVitals {...props} />;

const BossVitals: React.FC<TBossVitalsProps> = ({ entity, title, hpLabel }) => (
  <>
    {title}
    <div className="text-xs">
      <StaggerBar
        value={entity.hp}
        max={entity.max_hp}
        color="bg-hud-hp"
        glow="rgb(var(--hud-hp))"
        className="h-[18px]"
        taperTop={6}
        label={hpLabel}
      />
      {entity.max_mp ? (
        <StaggerBar
          value={entity.mp ?? 0}
          max={entity.max_mp}
          color="bg-hud-mp"
          className="h-3 w-[65%] -mt-[2px]"
          cutBottom={4}
          taperBottom={4}
        />
      ) : null}
    </div>
  </>
);

export const slant: TThemeParts = {
  CharacterVitals,
  PendingVitals,
  NearbyVitals,
  BossVitals,
  idleClassName: 'opacity-80 hover:opacity-100',
  bossClassName: 'w-56 -rotate-2',
  // leans with the bars above it
  effectsClassName: 'ml-[76px] -mt-1 w-72 -rotate-2 origin-left',
  partyClassName: 'flex flex-col gap-2',
  hasSharedEffects: false,
  isFocusFirst: false,
  hasReconnecting: false,
  nearbyClassName: 'pb-4 gap-x-1 md:gap-x-3 gap-y-1',
};
