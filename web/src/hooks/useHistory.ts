import { useEffect, useState } from 'react';

// caracAL samples every 30s, polling faster would only refetch the same points
const POLL_MS = 30_000;

export const useHistory = (rangeMs: number) => {
  const [samples, setSamples] = useState<API.THistorySample[]>([]);

  useEffect(() => {
    const poll = () =>
      fetch(`/history?range=${rangeMs}`)
        .then((res) => res.json())
        .then(setSamples)
        .catch(() => undefined);
    poll();
    const timer = setInterval(poll, POLL_MS);
    return () => clearInterval(timer);
  }, [rangeMs]);

  return samples;
};
