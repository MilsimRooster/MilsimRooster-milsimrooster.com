export const MAX_RUN_MS = 60 * 60 * 1000;
export const RUN_TTL_MS = MAX_RUN_MS + 15 * 60 * 1000;
const TARGETS = {
  boxes: [85, 0], cans: [140, 3], display: [320, 5], cart: [180, 8],
  car: [900, 25], luxury: [1800, 34], island: [50, 38]
};

export function nickname(value) {
  const name = typeof value === "string" ? value.trim() : "";
  return /^[A-Za-z0-9][A-Za-z0-9 _-]{1,19}$/.test(name) ? name : null;
}

// Sanity-check the v0.4 contact log and compute the score from it. This is
// abuse resistance, not authoritative replay: the browser still reports contacts.
export const CART_DAMAGE = Object.freeze({standard:1,rust:.82,speed:1.2,heavy:.72,tactical:1.08,gold:1});
export function validCart(value) { return typeof value === "string" && Object.hasOwn(CART_DAMAGE,value); }
export function validateRun(duration, events, cart = "standard") {
  if (!validCart(cart)) return null;
  const damageFactor = CART_DAMAGE[cart];
  if (!Number.isInteger(duration) || duration < 900 || duration > MAX_RUN_MS ||
      !Array.isArray(events) || events.length === 0 || events.length > 4000) return null;
  let hp = 100, score = 0, previous = 0, repair = -Infinity;
  let curb = -Infinity, hit = -Infinity, combo = 0;
  for (const event of events) {
    if (!Array.isArray(event) || event.length !== 3 || hp <= 0) return null;
    const [time, type, multiplier] = event;
    if (!Number.isFinite(time) || time < previous || time > duration + 0.5 ||
        typeof type !== "string" || !Number.isInteger(multiplier)) return null;
    previous = time;
    if (type === "repair") {
      if (multiplier !== 0 || time < 12000 || time - repair < 8000) return null;
      hp = Math.min(100, hp + 50);
      repair = time;
    } else if (type === "curb") {
      if (multiplier !== 0 || time - curb < 695) return null;
      curb = time;
      if (time - repair >= 2000 - 1e-7) hp -= Math.round(4 * damageFactor);
    } else {
      if (time < 900 || !Object.hasOwn(TARGETS, type)) return null;
      const next = Math.min(combo + 1, 5);
      const gap = time - hit;
      if (gap < 2180 ? multiplier !== next : gap > 2220 ? multiplier !== 1 :
          multiplier !== 1 && multiplier !== next) return null;
      // Seek targets actually supplied by v0.4; duration caps plus a rolling
      // contact budget below are intentionally conservative across frame rates.
      combo = multiplier;
      hit = time;
      const [value, damage] = TARGETS[type];
      score += value * multiplier;
      if (time - repair >= 2000 - 1e-7) hp -= Math.round(damage * damageFactor);
    }
  }
  let left = 0;
  for (let right = 0; right < events.length; right++) {
    while (events[right][0] - events[left][0] > 1000) left++;
    if (right - left >= 16) return null;
  }
  if (hp > 0 || Math.round(previous) !== duration || score <= 0) return null;
  return score;
}
