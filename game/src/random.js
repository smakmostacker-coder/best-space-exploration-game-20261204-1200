// Seeded randomness for EMBER BELT: one tiny generator, used everywhere a
// world needs to vary, so the same seed always builds the same sector and
// the same screenshot scenes stage the same frames.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [min, max] from the generator. */
export function rollInt(rand, min, max) {
  return min + Math.floor(rand() * (max - min + 1));
}

/** Pick one element of an array. */
export function pick(rand, list) {
  return list[Math.floor(rand() * list.length)];
}

/** A point inside a rectangle, away from its edges by `margin`. */
export function pointIn(rand, x, y, w, h, margin) {
  return {
    x: x + margin + rand() * (w - margin * 2),
    y: y + margin + rand() * (h - margin * 2),
  };
}
