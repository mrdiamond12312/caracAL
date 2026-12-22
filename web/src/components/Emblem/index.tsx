import React from 'react';

export type TEmblemProps = {
  /** a class, or `boss` */
  of: string;
};

/** A class's or boss's art, dimmed, behind where the portrait meets the name; goes first in the name's row */
export const Emblem: React.FC<TEmblemProps> = ({ of }) => (
  <img
    src={`/emblems/${of}-small.webp`}
    alt={of}
    className="pointer-events-none shrink-0 max-w-none relative -z-10 w-16 h-16 -my-6 -ml-7 -mr-10"
  />
);
