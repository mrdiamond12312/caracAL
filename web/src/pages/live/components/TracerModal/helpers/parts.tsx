import { PawPrint, Question, Skull, Sword, type Icon } from '@phosphor-icons/react';
import React from 'react';

import { humanize } from '@/utils/numbers';

import { CAUSE_COLOR } from './goldLedger';

export const IN = 'text-[rgb(var(--ledger-in))]';
export const OUT = 'text-[rgb(var(--ledger-out))]';

export const signed = (value: number) => `${value > 0 ? '+' : ''}${humanize(value)}`;

export const percent = (part: number, whole: number) => {
  const share = whole ? (100 * part) / whole : 0;
  return share > 0 && share < 1 ? '<1%' : `${Math.round(share)}%`;
};

type TCardProps = React.PropsWithChildren<{ title: string; aside?: React.ReactNode }>;

export const Card: React.FC<TCardProps> = ({ title, aside, children }) => (
  <section className="ui-card ledger-card px-3 py-2 bg-black/35">
    <h4 className="flex flex-wrap items-baseline justify-between gap-x-3 mb-1 small-caps text-body text-neutral-100">
      {title}
      {aside}
    </h4>
    {children}
  </section>
);

type TTileProps = { title: string; value: string; tone: 'gold' | 'in' | 'out'; note: string };

export const Tile: React.FC<TTileProps> = ({ title, value, tone, note }) => (
  <div className={`ui-card ledger-tile is-${tone} relative px-3 py-2`}>
    <div className="small-caps text-caption text-neutral-400">{title}</div>
    <div className="ledger-figure">{value}</div>
    <div className="text-caption text-neutral-400">{note}</div>
  </div>
);

/** ReferenceArea hands over the box in pixels; each theme gives the column its shape */
const column =
  (className: string) =>
  ({ x = 0, y = 0, width = 0, height = 0 }: any) => {
    const thick = Math.min(28, width * 0.6);
    return (
      <foreignObject x={x + (width - thick) / 2} y={y} width={thick} height={height}>
        <div
          className={`ledger-column h-full ${className}`}
          // they grow one after the other, left to right
          style={{ animationDelay: `${Math.round(x * 0.4)}ms` }}
        />
      </foreignObject>
    );
  };
export const IN_COLUMN = column('is-in');
export const OUT_COLUMN = column('is-out');

export const Key: React.FC<{ mark: string; className: string; text: string }> = ({
  mark,
  className,
  text,
}) => (
  <span className="text-caption text-neutral-300">
    <span className={className}>{mark}</span> {text}
  </span>
);

// two halves side by side, or stacked where they don't fit
export const HALVES = 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,22rem),1fr))] gap-x-2';

// masonry in two fixed columns, so opening a row never moves a card across; the last card fills up to the bottom
export const COLUMN = 'flex flex-col gap-2 min-w-0 [&>:last-child]:flex-1';

const CAUSE_ICON: Record<API.TDeathRow['cause'], Icon> = {
  mob: PawPrint,
  player: Sword,
  harakiri: Skull,
  unknown: Question,
};

/** The cause's colour and icon */
export const CauseBadge: React.FC<{
  cause: API.TDeathRow['cause'];
  size?: number;
  className?: string;
}> = ({ cause, size = 20, className = '' }) => {
  const CauseIcon = CAUSE_ICON[cause];
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full text-black ${className}`}
      style={{ width: size, height: size, background: CAUSE_COLOR[cause] }}
    >
      <CauseIcon weight="fill" size={size * 0.7} />
    </span>
  );
};
