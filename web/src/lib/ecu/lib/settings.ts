// stand-in for enhance-comm-ui src/lib/settings.ts: the combat text's two settings, kept in memory
import { COMBAT_TEXT_PREFS_CURRENT, type CombatTextPrefs } from './combatTextSettings';

type TSettings = { combatTextEnabled: boolean; combatText: CombatTextPrefs };

let settings: TSettings = {
  combatTextEnabled: true,
  combatText: {
    ...COMBAT_TEXT_PREFS_CURRENT,
    alpha: 1,
    // the longest the module allows: fewer, larger totals
    mergeWindowMs: 500,
    // the faint "2X" behind crits reads as a second number
    critBackdropAlpha: 0,
  },
};

export function getSettings(): TSettings {
  return settings;
}

export function patchSettings(partial: Partial<TSettings>): TSettings {
  settings = { ...settings, ...partial };
  return settings;
}
