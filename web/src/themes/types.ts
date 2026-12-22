import React from 'react';

type TVitalsProps = {
  /** what goes in the name row */
  title: React.ReactNode;
};

export type TCharacterVitalsProps = TVitalsProps & {
  beat: API.TBeat;
  isFocused: boolean;
  /** logged in a moment ago */
  isArriving?: boolean;
  /** the server it is on */
  realm?: string;
};

export type TNearbyVitalsProps = TVitalsProps & {
  entity: API.TEntity;
  /** came into sight or went a moment ago */
  coming?: 'came' | 'left';
};

export type TBossVitalsProps = TVitalsProps & { entity: API.TEntity; hpLabel: string };

export type TPendingVitalsProps = {
  name: string;
  /** logged in, but nothing heard from it yet */
  connected: boolean;
  /** the feed is lost, so its last values are old */
  isOffline?: boolean;
  /** its last beat, if it dropped out a moment ago */
  leaver?: API.TBeat;
};

/**
 * What a theme draws in its own shape: portrait, name row and bars.
 * Outlined text: write a number and its unit as one string, or the unit's outline covers the number.
 */
export type TThemeParts = {
  CharacterVitals: React.FC<TCharacterVitalsProps>;
  /** a roster character with no beat yet, or none anymore */
  PendingVitals: React.FC<TPendingVitalsProps>;
  NearbyVitals: React.FC<TNearbyVitalsProps>;
  BossVitals: React.FC<TBossVitalsProps>;
  /** size and lean of a boss's bars and effects */
  bossClassName: string;
  /** a character's card while another is selected */
  idleClassName: string;
  /** where a character's effects go under its bars */
  effectsClassName: string;
  /** how a party's cards line up */
  partyClassName: string;
  /** a party's effects in one strip, each once, instead of under every card */
  hasSharedEffects: boolean;
  /** the selected character trades places with its party's first */
  isFocusFirst: boolean;
  /** cards turn into PendingVitals while the feed is lost, instead of keeping their last values */
  hasReconnecting: boolean;
  /** gaps between the nearby units */
  nearbyClassName: string;
};
