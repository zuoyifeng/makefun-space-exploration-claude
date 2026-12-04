// Seeded randomness and the small maths the simulation and the art share. The same seed gives the
// same starfield, the same asteroids and therefore the same screenshot every time.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function range(random, min, max) {
  return min + (max - min) * random();
}

export function pick(random, list) {
  return list[Math.floor(random() * list.length) % list.length];
}

export const clamp = (value, min, max) => (value < min ? min : value > max ? max : value);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (t) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};

export function angleDelta(from, to) {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

/** A soft value noise in one dimension: the twinkle of a star or the flicker of an engine. */
export function wobble(t, seed) {
  return Math.sin(t * 1.7 + seed) * 0.55 + Math.sin(t * 0.53 + seed * 2.1) * 0.45;
}
