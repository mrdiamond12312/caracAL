import { useEffect, useRef, useState } from 'react';

const EMPTY_FEED: API.TLiveFeed = {
  beats: {},
  logs: {},
  hits: [],
  actions: [],
  texts: [],
  fx: [],
  roster: [],
};

// recent events kept for the map and the rolling DPS, caracAL now sends each one once
const KEEP_EVENTS_MS = 1500;
// the panels and graphs re-render this often, the map reads the ref every frame instead
const RENDER_MS = 250;

const EVENT_KEYS = ['hits', 'actions', 'texts', 'fx'] as const;

/**
 * @returns `feed` for React (throttled) and `feedRef`, always the newest, for the map's frame loop
 */
export const useLiveFeed = () => {
  const feedRef = useRef<API.TLiveFeed>(EMPTY_FEED);
  const [feed, setFeed] = useState<API.TLiveFeed>(EMPTY_FEED);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    // EventSource reconnects by itself when caracAL restarts; a hidden tab closes it to save
    // bandwidth, and the first message after reopening carries the full state again
    let source: EventSource | undefined;
    const onMessage = (event: MessageEvent) => {
      const msg = JSON.parse(event.data) as Partial<API.TLiveFeed>;
      const prev = feedRef.current;
      const next: API.TLiveFeed = {
        ...prev,
        beats: msg.beats ?? prev.beats,
        roster: msg.roster ?? prev.roster,
      };
      // logs come only when they changed
      if (msg.logs) next.logs = msg.logs;
      for (const key of EVENT_KEYS) {
        const fresh = (msg[key] ?? []) as { at: number }[];
        // kept relative to the newest stamp, so a clock skew to caracAL drops nothing
        const newest = fresh.at(-1)?.at ?? Date.now();
        (next[key] as { at: number }[]) = [
          ...(prev[key] as { at: number }[]).filter((item) => newest - item.at < KEEP_EVENTS_MS),
          ...fresh,
        ];
      }
      feedRef.current = next;
    };
    const open = () => {
      source = new EventSource('/live');
      source.onopen = () => setIsConnected(true);
      source.onerror = () => setIsConnected(false);
      source.onmessage = onMessage;
    };
    const onVisibility = () => {
      if (document.hidden) source?.close(), (source = undefined);
      else if (!source) open();
    };
    if (!document.hidden) open();
    document.addEventListener('visibilitychange', onVisibility);
    const render = setInterval(() => setFeed(feedRef.current), RENDER_MS);
    return () => {
      source?.close();
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(render);
    };
  }, []);

  return { feed, feedRef, isConnected };
};
