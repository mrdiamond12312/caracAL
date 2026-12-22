import { useEffect, useState } from 'react';

import { FOCUS_CYCLE_MS } from '@/const/live';

/** Cycles through the characters, unless one is pinned by a click or the cycle is paused */
export const useFocus = (names: string[], isPaused: boolean) => {
  const [cycle, setCycle] = useState(0);
  const [pinned, setPinned] = useState<string>();

  useEffect(() => {
    if (isPaused) return;
    const timer = setInterval(() => setCycle((value) => value + 1), FOCUS_CYCLE_MS);
    return () => clearInterval(timer);
  }, [isPaused]);

  // clicking the pinned character again resumes the cycle
  const selectHandler = (name: string) =>
    setPinned((current) => (current === name ? undefined : name));

  const focus = pinned && names.includes(pinned) ? pinned : names[cycle % names.length];

  return { focus, pinned, selectHandler };
};
