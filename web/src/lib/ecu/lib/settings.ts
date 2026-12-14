// stand-in for enhance-comm-ui src/lib/settings.ts: the combat text's two settings, kept in memory
import { COMBAT_TEXT_PREFS_CURRENT, type CombatTextPrefs } from './combatTextSettings';

type TSettings = { combatTextEnabled: boolean; combatText: CombatTextPrefs };

let settings: TSettings = { combatTextEnabled: true, combatText: { ...COMBAT_TEXT_PREFS_CURRENT } };

export function getSettings(): TSettings {
  return settings;
}

export function patchSettings(partial: Partial<TSettings>): TSettings {
  settings = { ...settings, ...partial };
  return settings;
}
