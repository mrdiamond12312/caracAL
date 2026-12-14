import React from 'react';

import { LOG_LEVEL_COLOR } from '@/const/live';

// LogPrinter's colours, by character class id and by the `col` a script asks for
const CLID_COLOR: Record<number, string> = {
  1: 'text-neutral-400',
  2: 'text-red-400',
  3: 'text-cyan-400',
  4: 'text-fuchsia-400',
  5: 'text-yellow-300',
  6: 'text-green-400',
  7: 'text-blue-400',
};
const COL_COLOR: Record<string, string> = {
  gray: 'text-neutral-400',
  red: 'text-red-400',
  cyan: 'text-cyan-400',
  magenta: 'text-fuchsia-400',
  yellow: 'text-yellow-300',
  green: 'text-green-400',
  blue: 'text-blue-400',
};
const LEVEL_NAME: Record<number, string> = {
  10: 'TRACE',
  20: 'DEBUG',
  30: 'INFO',
  40: 'WARN',
  50: 'ERROR',
  60: 'FATAL',
};
// what LogPrinter folds into the line itself or ignores
const SHOWN = new Set([
  'time',
  'level',
  'msg',
  'val',
  'id',
  'cname',
  'clid',
  'type',
  'func',
  'col',
]);

const clock = (time?: number) =>
  time ? new Date(time).toLocaleTimeString([], { hour12: false }) : '--:--:--';

/** pino-pretty's extras: everything else on the entry, empty args skipped */
const extrasOf = (line: API.TLogLine) => {
  const extras = Object.entries(line).filter(
    ([key, value]) =>
      !SHOWN.has(key) && !(key === 'args' && Array.isArray(value) && value.length === 0),
  );
  return extras.length ? JSON.stringify(Object.fromEntries(extras)) : '';
};

export type TLogLineProps = {
  line: API.TLogLine;
  /** the modal shows who logged it and the level; the feed knows who */
  isFull?: boolean;
};

/** One caracAL log entry, laid out like LogPrinter's console line */
export const LogLine: React.FC<TLogLineProps> = ({ line, isFull }) => {
  const levelColor = LOG_LEVEL_COLOR[line.level ?? 30] ?? 'text-neutral-100';
  const text = 'msg' in line ? line.msg : 'val' in line ? `= ${String(line.val)}` : '';
  const extras = extrasOf(line);
  return (
    <div className={isFull ? 'break-words' : 'truncate'}>
      <span className="text-neutral-500">{clock(line.time)} </span>
      {isFull && (
        <>
          <span className={levelColor}>{LEVEL_NAME[line.level ?? 30] ?? line.level} </span>
          <span className={line.cname ? CLID_COLOR[line.clid ?? 0] ?? '' : 'font-bold'}>
            {line.cname ?? 'caracAL'}{' '}
          </span>
        </>
      )}
      <span className="text-neutral-500">
        {line.type ?? 'unspecified'}
        {line.func ? `.${line.func}()` : ''}{' '}
      </span>
      <span className={(line.col && COL_COLOR[line.col]) || levelColor}>{text}</span>
      {extras && <span className="text-neutral-500"> {extras}</span>}
    </div>
  );
};
