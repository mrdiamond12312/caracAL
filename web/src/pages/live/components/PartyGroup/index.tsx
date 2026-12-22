import React from 'react';

import { EffectsRow } from '@/components/EffectsRow';
import { useThemeParts } from '@/themes';

import { TComing } from '../../hooks/useComings';
import { CharacterHud } from '../CharacterHud';

export type TPartyGroupProps = {
  /** its leader's name, empty for characters without a party */
  party: string;
  members: string[];
  beats: Record<string, API.TBeat>;
  /** the feed is lost */
  isOffline: boolean;
  /** who just logged in or dropped out */
  comings: Map<string, TComing>;
  connectedNames: string[];
  focus?: string;
  pinned?: string;
  showGear: boolean;
  realmOf: (name: string) => string | undefined;
  onSelect: (name: string) => void;
};

/** Every effect in the party once, from whoever has it longest */
const sharedConditions = (beats: API.TBeat[]) => {
  const shared: NonNullable<API.TBeat['s']> = {};
  for (const beat of beats)
    for (const [id, condition] of Object.entries(beat.s ?? {}))
      if (condition && (!shared[id] || (condition.ms ?? 0) > (shared[id]!.ms ?? 0)))
        shared[id] = condition;
  return shared;
};

/** One party of our own characters */
export const PartyGroup: React.FC<TPartyGroupProps> = ({
  party,
  members,
  beats,
  isOffline,
  comings,
  connectedNames,
  focus,
  pinned,
  showGear,
  realmOf,
  onSelect,
}) => {
  const { partyClassName, hasSharedEffects, isFocusFirst, hasReconnecting, PendingVitals } =
    useThemeParts();
  // CSS order: a card moved in the DOM would replay its animations
  const focusIndex = isFocusFirst && focus ? members.indexOf(focus) : -1;
  const orderOf = (index: number) =>
    focusIndex < 0 ? index : index === focusIndex ? 0 : index === 0 ? focusIndex : index;
  const isReconnecting = isOffline && hasReconnecting;
  const isShared = hasSharedEffects && !!party;
  return (
    <div className="shrink-0 flex flex-col gap-2">
      <div className="relative z-[2] pl-2 font-title small-caps text-sm text-hud-accent [-webkit-text-stroke:3px_rgb(var(--hud-ink))] [paint-order:stroke_fill]">
        {party ? `Party · ${party}` : 'No party'}
      </div>
      {/* the gear beside each card needs a column */}
      <div className={showGear ? 'flex flex-col gap-2' : partyClassName}>
        {members.map((name, index) => (
          <div
            key={name}
            className="flex"
            data-first={orderOf(index) === 0 || undefined}
            data-last={orderOf(index) === members.length - 1 || undefined}
            style={{ order: orderOf(index) }}
          >
            {beats[name] && !isReconnecting ? (
              <CharacterHud
                name={name}
                beat={beats[name]}
                realm={realmOf(name)}
                isFocused={name === focus}
                isPinned={name === pinned}
                showGear={showGear}
                hasEffects={!isShared}
                isArriving={comings.get(name)?.kind === 'came'}
                onSelect={onSelect}
              />
            ) : (
              <PendingVitals
                name={name}
                connected={connectedNames.includes(name)}
                isOffline={isReconnecting}
                leaver={comings.get(name)?.kind === 'left' ? comings.get(name)?.beat : undefined}
              />
            )}
          </div>
        ))}
      </div>
      {isShared && !isReconnecting && (
        <EffectsRow
          id={party}
          conditions={sharedConditions(
            members.filter((name) => beats[name]).map((name) => beats[name]),
          )}
          className="ml-3 max-w-[calc(100vw-48px)]"
        />
      )}
    </div>
  );
};
