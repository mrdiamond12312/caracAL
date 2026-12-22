import { ArrowsOut } from '@phosphor-icons/react';
import React from 'react';

import { LogLine } from '@/components/LogLine';

export type TLogFeedProps = {
  name?: string;
  lines: API.TLogLine[];
  onZoom: () => void;
};

/** The focused character's latest log lines, newest at the bottom */
export const LogFeed: React.FC<TLogFeedProps> = ({ name, lines, onZoom }) => (
  <div
    data-mark="Log"
    className="ui-panel is-padded bg-hud-panel/80 backdrop-blur-sm border-r-4 border-hud-accent p-2 font-title"
  >
    <div className="flex items-center mb-1">
      <span className="ui-title small-caps text-base text-hud-accent">caracAL thread's logs</span>
      <button
        type="button"
        onClick={onZoom}
        title="Open the whole caracAL log"
        className="ui-button is-icon pointer-events-auto ml-auto text-neutral-300 hover:text-hud-accent"
      >
        <ArrowsOut size={18} weight="bold" />
      </button>
    </div>
    <div className="flex flex-col justify-end h-[13.75rem] overflow-hidden text-base leading-snug">
      {lines.slice(-10).map((line, index) => (
        <LogLine key={index} line={line} />
      ))}
    </div>
  </div>
);
