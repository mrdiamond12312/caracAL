import { CircleNotch, Question, Skull } from '@phosphor-icons/react';
import React from 'react';

import { callCostTone, CC_LIMIT, isBoss } from '@/const/live';
import { resolveClassColor } from '@/lib/ecu/lib/colors';
import { MonsterPortrait, Portrait } from '@/pages/live/components/Portrait';

import {
  TBossVitalsProps,
  TCharacterVitalsProps,
  TNearbyVitalsProps,
  TPendingVitalsProps,
  TThemeParts,
} from '../types';
import { UnitPlate } from './UnitPlate';
import './styles.css';

const CharacterVitals: React.FC<TCharacterVitalsProps> = ({
  beat,
  realm,
  isFocused,
  isArriving,
  title,
}) => (
  <UnitPlate
    size={isFocused ? 'focused' : 'idle'}
    impact={isFocused || isArriving ? 'land' : undefined}
    unit={beat}
    title={
      <div
        className={`flex items-center gap-1.5 font-title small-caps text-neutral-100 [-webkit-text-stroke:3px_rgb(var(--hud-ink))] [paint-order:stroke_fill] ${
          isFocused ? 'text-base' : 'text-sm leading-6'
        }`}
      >
        {title}
        {isFocused && (
          <span className="ml-auto shrink-0 text-xs text-neutral-400">
            {realm && <span className="text-hud-accent">{realm} · </span>}
            {`${Math.round(beat.ping)}ms`}
          </span>
        )}
      </div>
    }
    face={<Portrait skin={beat.skin} cx={beat.cx} isDead={beat.rip} className="w-full h-full" />}
    faceColor={resolveClassColor(beat.ctype)}
    faceBar={
      <div
        className={`h-full origin-left ${callCostTone(beat.cc)[0]}`}
        style={{ transform: `scaleX(${Math.min(1, beat.cc / CC_LIMIT).toFixed(3)})` }}
      />
    }
    hpLabel={beat.rip && <Skull weight="fill" className="text-hud-hp" />}
    foot={isFocused && `${beat.hp} / ${beat.max_hp}`}
    under={
      <div className="flex gap-1 [word-spacing:-2px] font-title text-xs leading-none text-white [-webkit-text-stroke:3px_rgb(var(--hud-ink))] [paint-order:stroke_fill]">
        <span>Lv {beat.level}</span>
        {isFocused ? (
          <span className="text-neutral-400">{`${((100 * beat.xp) / beat.max_xp).toFixed(
            1,
          )}%`}</span>
        ) : (
          <span className="text-neutral-400">
            {realm && <span className="text-hud-accent">{realm} · </span>}
            {`${Math.round(beat.ping)}ms`}
          </span>
        )}
        {isFocused && <span className={callCostTone(beat.cc)[1]}>CC {Math.round(beat.cc)}</span>}
      </div>
    }
  />
);

const PendingVitals: React.FC<TPendingVitalsProps> = ({ name, connected, isOffline, leaver }) => (
  <UnitPlate
    size="idle"
    impact={leaver && 'knock-out'}
    pendingText={isOffline ? 'reconnecting…' : connected ? 'connecting…' : 'logging in…'}
    title={
      <div className="truncate-outlined font-title small-caps text-sm leading-6 text-neutral-400 [-webkit-text-stroke:3px_rgb(var(--hud-ink))] [paint-order:stroke_fill]">
        {name}
      </div>
    }
    face={
      leaver ? (
        <Portrait skin={leaver.skin} cx={leaver.cx} className="w-full h-full" />
      ) : isOffline ? (
        // in steps, so it costs 8 frames a second and can stay in low performance mode
        <CircleNotch
          weight="bold"
          size={22}
          className="mb-1 text-hud-accent animate-[spin_1s_steps(8)_infinite] motion-reduce:animate-none"
        />
      ) : (
        <Question weight="bold" size={22} className="mb-1 text-neutral-400" />
      )
    }
  />
);

const IMPACT = { came: 'land', left: 'knock-out' } as const;

const PlayerVitals: React.FC<TNearbyVitalsProps> = ({ entity, title, coming }) => (
  <UnitPlate
    size="compact"
    impact={coming && IMPACT[coming]}
    unit={entity}
    title={title}
    face={
      <Portrait
        skin={entity.skin}
        cx={entity.cx ?? {}}
        isDead={entity.rip}
        className="w-full h-full"
      />
    }
    faceColor={resolveClassColor(entity.ctype)}
  />
);

const MonsterVitals: React.FC<TNearbyVitalsProps> = ({ entity, title, coming }) => {
  const isBossRow = isBoss(entity.mtype);
  const portrait = (
    <MonsterPortrait
      mtype={entity.mtype!}
      className={`w-full h-full ${
        isBossRow ? '[filter:drop-shadow(0_0_4px_rgb(var(--hud-hp)))]' : ''
      }`}
    />
  );
  return (
    <UnitPlate
      size="compact"
      impact={coming && IMPACT[coming]}
      unit={entity}
      isMonster
      title={title}
      face={portrait}
    />
  );
};

const NearbyVitals: React.FC<TNearbyVitalsProps> = (props) =>
  props.entity.mtype ? <MonsterVitals {...props} /> : <PlayerVitals {...props} />;

const BossVitals: React.FC<TBossVitalsProps> = ({ entity, title, hpLabel }) => (
  <UnitPlate
    size="boss"
    unit={entity}
    isMonster
    title={title}
    face={<MonsterPortrait mtype={entity.mtype!} className="w-full h-full" />}
    hpLabel={hpLabel}
  />
);

export const zzz: TThemeParts = {
  CharacterVitals,
  PendingVitals,
  NearbyVitals,
  BossVitals,
  idleClassName: '',
  bossClassName: 'w-max',
  effectsClassName: 'ml-6 mt-1.5 w-80',
  // beside the right sidebar; stacked in portrait: without a viewport tag phones pass for 980px wide
  partyClassName:
    'plate-row flex flex-col gap-1 landscape:flex-row landscape:flex-wrap landscape:items-start landscape:gap-x-0 landscape:max-w-[calc(100vw-476px)]',
  hasSharedEffects: true,
  isFocusFirst: true,
  hasReconnecting: true,
  nearbyClassName: 'plate-grid pb-1 gap-x-0 gap-y-2 !pr-4',
};
