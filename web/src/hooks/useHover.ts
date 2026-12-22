import React, { useState } from 'react';

export type TPoint = { x: number; y: number };

/**
 * Where the mouse is over an element, for a HoverCard. The innermost element with these handlers
 * wins, so an effect's card replaces its character's instead of joining it.
 */
export const useHover = () => {
  const [at, setAt] = useState<TPoint>();
  const handlers = {
    'data-hover': '',
    onMouseMove: (event: React.MouseEvent) =>
      setAt(
        (event.target as Element).closest('[data-hover]') === event.currentTarget
          ? { x: event.clientX, y: event.clientY }
          : undefined,
      ),
    onMouseLeave: () => setAt(undefined),
  };
  return [at, handlers] as const;
};
