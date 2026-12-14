import { useEffect, useState } from 'react';

import { THEME_STORAGE_KEY, THEMES, TTheme } from '@/const/theme';

const storedTheme = () => {
  const stored = localStorage.getItem(THEME_STORAGE_KEY) as TTheme | null;
  return stored && THEMES.includes(stored) ? stored : THEMES[0];
};

export const useTheme = () => {
  const [theme, setTheme] = useState<TTheme>(storedTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  const themeHandler = (value: TTheme) => setTheme(value);

  return { theme, themeHandler };
};
