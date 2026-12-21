export const MAX_RUN_MS = 60 * 60 * 1000;
export const RUN_TTL_MS = MAX_RUN_MS + 15 * 60 * 1000;
export const MAX_EVENTS = 5000;
export function nickname(value) {
  const name = typeof value === "string" ? value.trim() : "";
  return /^[A-Za-z0-9][A-Za-z0-9 _-]{1,19}$/.test(name) ? name : null;
}
// Recalculate points from sequential cleared-wave reports; these checks bound
// abuse but are not authoritative replay of a browser game.
export function validateRun(duration, events) {
  if (!Number.isSafeInteger(duration) || duration < 2700 || duration > MAX_RUN_MS ||
      !Array.isArray(events) || !events.length || events.length > MAX_EVENTS) return null;
  let score = 0, previous = 0;
  for (let i = 0; i < events.length; i++) {
    const entry = events[i];
    if (!Array.isArray(entry) || entry.length !== 3) return null;
    const [time, wave, flags] = entry;
    if (!Number.isSafeInteger(time) || time > duration || (i === 0 ? time < 2700 : time - previous < 550) ||
        wave !== i || !Number.isInteger(flags) || flags < 0 || flags > 3 ||
        ((flags & 2) && i % 4 !== 3)) return null;
    previous = time;
    score += 100 + ((flags & 1) ? 150 : 0) + ((flags & 2) ? 250 : 0);
  }
  return score;
}
