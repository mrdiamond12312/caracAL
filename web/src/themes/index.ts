import { createContext, useContext } from 'react';

import { THEMES, TTheme } from '@/const/theme';

import { slant } from './slant';
import { TThemeParts } from './types';
import { zzz } from './zzz';

const PARTS: Record<TTheme, TThemeParts> = { slant, zzz };

export const ThemeContext = createContext<TTheme>(THEMES[0]);

export const useThemeParts = () => PARTS[useContext(ThemeContext)];
