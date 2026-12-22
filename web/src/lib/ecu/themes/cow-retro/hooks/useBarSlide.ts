// vendored unchanged from enhance-comm-ui@cf8c960 src/themes/cow-retro/hooks/useBarSlide.ts
import { getReact } from '../../../host/react';
import { nextBarSlide, type TBarSlide } from '../helpers/barSlide';

/** How full a bar is, and the loss or gain it is still showing */
export const useBarSlide = (value = 0, max = 0): TBarSlide => {
  const last = getReact().useRef(null) as { current: TBarSlide | null };
  last.current = nextBarSlide(last.current, value, max, Date.now());
  return last.current;
};
