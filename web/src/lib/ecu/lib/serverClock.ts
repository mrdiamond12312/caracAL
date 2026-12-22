// vendored unchanged from enhance-comm-ui@cf8c960 src/lib/serverClock.ts
/**
 * Game server clock minus this PC's clock. Fed by `server_info` (~1 Hz), whose
 * `schedule.server_time` is the only time the server sends; hits and actions
 * carry none, so events stay stamped with the local `Date.now()` on arrival and
 * only displayed wall times are shifted. A PC clock can be off by a minute+.
 */
let offsetMs = 0;

export function noteServerTime(serverTime: unknown): void {
  if (typeof serverTime === "number" && serverTime > 0) offsetMs = serverTime - Date.now();
}

/** A local `Date.now()` stamp as the server's clock read it. */
export const toServerMs = (localMs: number): number => localMs + offsetMs;

export const serverNow = (): number => toServerMs(Date.now());
