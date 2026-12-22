/** Shapes of the bars and cards, one folder each in src/themes */
export const THEMES = ['slant', 'zzz'] as const;

export type TTheme = (typeof THEMES)[number];

/** Colours only, each works with every theme */
export const COLOR_PROFILES = ['default', 'night'] as const;

export type TColorProfile = (typeof COLOR_PROFILES)[number];

// not caracal-live-theme: browsers have `zzz` saved there for what is now `slant`
export const THEME_STORAGE_KEY = 'caracal-live-bar-theme';
export const COLOR_PROFILE_STORAGE_KEY = 'caracal-live-color-profile';
