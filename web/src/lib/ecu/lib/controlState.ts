// stand-in for enhance-comm-ui src/lib/controlState.ts: the crowd control the effects model always shows, copied as it is
const HARD_CC = [
  { id: 'stoned', fallbackSkin: 'condition_neutral' },
  { id: 'deepfreezed', fallbackSkin: 'condition_bad' },
  { id: 'stunned', fallbackSkin: 'condition_bad' },
  { id: 'fingered', fallbackSkin: 'condition_neutral' },
  { id: 'sleeping', fallbackSkin: 'condition_bad' },
];

export const PROMOTED_HARD_CC_IDS = HARD_CC.map((d) => d.id);

export function hardCcFallbackSkin(id: string): string | undefined {
  return HARD_CC.find((d) => d.id === id)?.fallbackSkin;
}
