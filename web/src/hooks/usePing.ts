import { useEffect, useState } from 'react';

const PING_MS = 5_000;

/** Round trip from this browser to the dashboard server, timed on a tiny request */
export const usePing = () => {
  const [ping, setPing] = useState<number>();

  useEffect(() => {
    const measure = () => {
      const start = performance.now();
      fetch('/', { method: 'HEAD', cache: 'no-store' })
        .then(() => setPing(Math.round(performance.now() - start)))
        .catch(() => setPing(undefined));
    };
    measure();
    const timer = setInterval(measure, PING_MS);
    return () => clearInterval(timer);
  }, []);

  return ping;
};
