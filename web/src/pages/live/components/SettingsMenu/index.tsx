import { GearSix } from '@phosphor-icons/react';
import React from 'react';

import { VIEW } from '@/const/live';
import { COLOR_PROFILES, THEMES } from '@/const/theme';
import type { useSavedFlag } from '@/hooks/useSavedFlag';
import type { useTheme } from '@/hooks/useTheme';

type TFlag = ReturnType<typeof useSavedFlag>;

export type TSettingsMenuProps = ReturnType<typeof useTheme> & {
  view: VIEW;
  viewHandler: (view: VIEW) => void;
  smallCaps: TFlag;
  eyeCandy: TFlag;
  lowPerformance: TFlag;
};

type TChoiceProps<T extends string> = {
  label: string;
  title?: string;
  options: readonly T[];
  value: T;
  chooseHandler: (option: T) => void;
};

const Choice = <T extends string>({
  label,
  title,
  options,
  value,
  chooseHandler,
}: TChoiceProps<T>) => (
  <>
    <span title={title}>{label}</span>
    <div role="group" aria-label={label} className="ui-tabs grid grid-flow-col auto-cols-fr">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => chooseHandler(option)}
          className={`ui-button px-3 small-caps ${
            value === option ? 'bg-hud-accent text-hud-ink' : 'text-neutral-300 hover:text-white'
          }`}
        >
          {option}
        </button>
      ))}
    </div>
  </>
);

const ON_OFF = ['On', 'Off'] as const;

const flagProps = ({ isOn, toggleHandler }: TFlag) => ({
  options: ON_OFF,
  value: ON_OFF[isOn ? 0 : 1],
  chooseHandler: (option: string) => (option === 'On') !== isOn && toggleHandler(),
});

const MENU_ID = 'settings-menu';
// the browser's own popover closes on Escape and on a click elsewhere; React 18 has no types for it
const OPENS_MENU = { popovertarget: MENU_ID };
const IS_MENU = { popover: 'auto' };

/** The bottom bar's settings button, and the menu it opens above the bar */
export const SettingsMenu: React.FC<TSettingsMenuProps> = ({
  view,
  viewHandler,
  theme,
  themeHandler,
  colorProfile,
  colorProfileHandler,
  smallCaps,
  eyeCandy,
  lowPerformance,
}) => (
  <>
    <button
      type="button"
      {...OPENS_MENU}
      className="ui-button shrink-0 flex items-center gap-1 px-2 small-caps text-neutral-300 hover:text-white"
    >
      <GearSix weight="fill" />
      Settings
    </button>
    {/* its own box: the panel inside may be positioned by the theme; the padding shows its shadow */}
    <div
      {...IS_MENU}
      id={MENU_ID}
      className="inset-auto left-3 bottom-14 m-0 p-0 pr-2 pb-2 border-0 bg-transparent"
    >
      <div className="ui-panel is-padded grid grid-cols-[auto_1fr] items-center gap-x-6 gap-y-2 p-3 bg-hud-panel/95 border-r-4 border-hud-accent font-title text-base small-caps text-neutral-300">
        <Choice
          label="View"
          options={Object.values(VIEW)}
          value={view}
          chooseHandler={viewHandler}
        />
        <Choice label="Theme" options={THEMES} value={theme} chooseHandler={themeHandler} />
        <Choice
          label="Colours"
          options={COLOR_PROFILES}
          value={colorProfile}
          chooseHandler={colorProfileHandler}
        />
        <Choice
          label="Small caps"
          title="Small capitals in names and titles"
          {...flagProps(smallCaps)}
        />
        <Choice
          label="Eye candy"
          title="Projectile tails and fancy skill lines; always off in low performance mode"
          {...flagProps(eyeCandy)}
        />
        <Choice
          label="Low perf"
          title="Low performance mode: bars snap, rings step, no glow, blur or eye candy"
          {...flagProps(lowPerformance)}
        />
      </div>
    </div>
  </>
);
