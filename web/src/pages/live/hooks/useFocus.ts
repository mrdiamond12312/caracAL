import { useEffect, useState } from 'react';

import { FOCUS_CYCLE_MS } from '@/const/live';

/** Cycles the camera through the characters, unless one is pinned by a click */
export const useFocus = (names: string[]) => {
  const [cycle, setCycle] = useState(0);
  const [pinned, setPinned] = useState<string>();

  useEffect(() => {
    const timer = setInterval(() => setCycle((value) => value + 1), FOCUS_CYCLE_MS);
    return () => clearInterval(timer);
  }, []);

  // clicking the pinned character again resumes the cycle
  const selectHandler = (name: string) =>
    setPinned((current) => (current === name ? undefined : name));

  const focus = pinned && names.includes(pinned) ? pinned : names[cycle % names.length];

  return { focus, pinned, selectHandler };
};
