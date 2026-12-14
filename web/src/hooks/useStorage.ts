import { useEffect, useState } from 'react';

import { STORAGE_POLL_MS } from '@/const/live';

export const useStorage = () => {
  const [storage, setStorage] = useState<API.TStorage>({ local: {}, session: {} });

  useEffect(() => {
    const poll = () =>
      fetch('/storage')
        .then((res) => res.json())
        .then(setStorage)
        .catch(() => undefined);
    poll();
    const timer = setInterval(poll, STORAGE_POLL_MS);
    return () => clearInterval(timer);
  }, []);

  return storage;
};
