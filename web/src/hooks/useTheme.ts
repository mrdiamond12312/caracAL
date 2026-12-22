import { useEffect, useState } from 'react';

import {
  COLOR_PROFILE_STORAGE_KEY,
  COLOR_PROFILES,
  THEME_STORAGE_KEY,
  THEMES,
} from '@/const/theme';

/** A choice saved in this browser and set on <html> for global.css; the first name is the default */
const useSavedChoice = <T extends string>(
  names: readonly T[],
  storageKey: string,
  attribute: string,
) => {
  const [choice, setChoice] = useState<T>(
    () => names.find((name) => name === localStorage.getItem(storageKey)) ?? names[0],
  );

  useEffect(() => {
    document.documentElement.setAttribute(attribute, choice);
    localStorage.setItem(storageKey, choice);
  }, [choice, storageKey, attribute]);

  return [choice, setChoice] as const;
};

export const useTheme = () => {
  const [theme, themeHandler] = useSavedChoice(THEMES, THEME_STORAGE_KEY, 'data-theme');
  const [colorProfile, colorProfileHandler] = useSavedChoice(
    COLOR_PROFILES,
    COLOR_PROFILE_STORAGE_KEY,
    'data-colors',
  );

  return { theme, themeHandler, colorProfile, colorProfileHandler };
};
