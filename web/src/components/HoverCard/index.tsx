import React, { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

import { TPoint } from '@/hooks/useHover';

export type THoverCardProps = {
  at: TPoint;
  title: React.ReactNode;
  children?: React.ReactNode;
};

export type TCardLine = { label: string; value: React.ReactNode; color?: string };

const GAP = 12;
const EDGE = 8;

/** Beside the cursor, on the side of it with more room, and never past the screen's edge */
const place = (at: number, size: number, screen: number) =>
  Math.max(EDGE, Math.min(at > screen / 2 ? at - GAP - size : at + GAP, screen - size - EDGE));

/** The client's item card beside the cursor */
export const HoverCard: React.FC<THoverCardProps> = ({ at, title, children }) => {
  const cardRef = useRef<HTMLDivElement>(null);
  // needs the card's size, which changes as effects come and go
  useLayoutEffect(() => {
    const card = cardRef.current!;
    card.style.left = `${place(at.x, card.offsetWidth, innerWidth)}px`;
    card.style.top = `${place(at.y, card.offsetHeight, innerHeight)}px`;
  });
  return createPortal(
    <div
      ref={cardRef}
      className="fixed left-0 top-0 z-50 w-max max-w-[320px] overflow-hidden px-4 py-3 bg-black border-4 border-neutral-500 font-title text-body leading-6 text-[#E4E4E4] pointer-events-none"
    >
      <div className="inline-block mb-1 border-b-2 border-dashed border-neutral-500">{title}</div>
      {children}
    </div>,
    document.body,
  );
};

export const CardLines: React.FC<{ lines: TCardLine[] }> = ({ lines }) => (
  <>
    {lines.map(({ label, value, color = 'gray' }) => (
      <div key={label}>
        <span style={{ color }}>{label}</span>: {value}
      </div>
    ))}
  </>
);
