import React, { useLayoutEffect, useRef, useState } from 'react';

import { balance } from './balance';
import { COLUMN, HALVES } from './parts';

export type TMasonryProps = React.PropsWithChildren<{
  rangeMs: number;
  samples: API.THistorySample[];
}>;

/** Cards in two columns of about the same height, the first two side by side on top; placed once per range, so opening a row never moves a card across */
export const Masonry: React.FC<TMasonryProps> = ({ rangeMs, samples, children }) => {
  const cards = React.Children.toArray(children);
  const gridRef = useRef<HTMLDivElement>(null);
  const placedRef = useRef(0);
  const [sides, setSides] = useState(() => cards.map((_, index) => index % 2));

  // a new range still shows the old samples until its own come, so this waits for them and not for rangeMs
  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid || !samples.length || placedRef.current === rangeMs) return;
    placedRef.current = rangeMs;
    // the last card of a column is stretched otherwise
    grid.style.alignItems = 'start';
    const heights: number[] = [];
    [...grid.children].forEach((column, side) => {
      const indexes = sides.flatMap((own, index) => (own === side ? index : []));
      indexes.forEach((index, at) => {
        heights[index] = (column.children[at] as HTMLElement).offsetHeight;
      });
    });
    grid.style.alignItems = '';
    setSides(balance(heights));
  }, [samples]);

  return (
    <div ref={gridRef} className={`${HALVES} gap-y-2`}>
      {[0, 1].map((side) => (
        <div key={side} className={COLUMN}>
          {cards.filter((_, index) => sides[index] === side)}
        </div>
      ))}
    </div>
  );
};
