/**
 * Positions arrive with the 20 Hz beat, so drawn as-is everything (and the camera) steps 20
 * times a second. Each id is drawn sliding from its previous beat position to its newest one
 * over the gap between them: one beat (~50ms) behind, smooth at any refresh rate.
 */
type TTrack = { fromX: number; fromY: number; toX: number; toY: number; at: number; span: number; heading?: number };

// beats are 50ms apart; a longer gap (stall, reconnect) still eases in this fast
const MAX_SPAN_MS = 150;
// teleports, doors and blinks snap instead of gliding across the map
const SNAP_PX = 120;

export const createSmoother = () => {
  const tracks = new Map<string, TTrack>();

  /** @returns where to draw `id` now and the way it last moved, given its latest known position */
  const at = (id: string, x: number, y: number, now = performance.now()) => {
    let track = tracks.get(id);
    if (!track || Math.hypot(x - track.toX, y - track.toY) > SNAP_PX) {
      track = { fromX: x, fromY: y, toX: x, toY: y, at: now, span: 1 };
      tracks.set(id, track);
    } else if (x !== track.toX || y !== track.toY) {
      // start from where it is drawn now, so a beat arriving early doesn't jump back
      const shown = position(track, now);
      track.span = Math.min(MAX_SPAN_MS, Math.max(16, now - track.at));
      track.heading = (Math.atan2(y - track.toY, x - track.toX) * 180) / Math.PI;
      Object.assign(track, { fromX: shown.x, fromY: shown.y, toX: x, toY: y, at: now });
    }
    return position(track, now);
  };

  const position = (track: TTrack, now: number) => {
    const t = Math.min(1, (now - track.at) / track.span);
    return { x: track.fromX + (track.toX - track.fromX) * t, y: track.fromY + (track.toY - track.fromY) * t, heading: track.heading };
  };

  /** ids not seen this frame are forgotten, so a returning one snaps to where it is */
  const keep = (ids: Set<string>) => {
    for (const id of tracks.keys()) if (!ids.has(id)) tracks.delete(id);
  };

  const clear = () => tracks.clear();

  return { at, keep, clear };
};
