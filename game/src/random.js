// Seeded random numbers for EMBER CIRCUIT.
// Every random choice in the game (world decoration, AI jitter, particles)
// comes from one of these streams so a race can be replayed exactly:
// same seed + same inputs = same race, same screenshots.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A small stream wrapper with the helpers the game needs.
export function makeRng(seed) {
  const next = mulberry32(seed);
  return {
    next,
    // float in [min, max)
    range(min, max) { return min + (max - min) * next(); },
    // integer in [min, max]
    int(min, max) { return min + Math.floor(next() * (max - min + 1)); },
    // pick one element
    pick(list) { return list[Math.floor(next() * list.length)]; },
    // true with probability p
    chance(p) { return next() < p; },
    // gaussian-ish in [-1, 1] (sum of two uniforms)
    bell() { return next() + next() - 1; },
  };
}
