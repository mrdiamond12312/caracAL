export const THEMES = ['zzz', 'night'] as const;

export type TTheme = (typeof THEMES)[number];

export const THEME_STORAGE_KEY = 'caracal-live-theme';
