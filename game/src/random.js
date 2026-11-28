// Deterministic randomness: a mulberry32 generator for world generation, cheap integer hashes
// for texture noise, and smooth value noise with fbm on top. The same seed always builds the
// same world, which is what makes a screenshot (and a run) repeatable.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix, iy) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function hash3(ix, iy, iz) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(iz | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The smoothstep used by both noises. */
const fade = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

/** Value noise in -1..1. */
export function noise2(x, y, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = fade(x - x0);
  const fy = fade(y - y0);
  const sx = seed * 0.017;
  const a = hash2(x0 + sx, y0);
  const b = hash2(x0 + 1 + sx, y0);
  const c = hash2(x0 + sx, y0 + 1);
  const d = hash2(x0 + 1 + sx, y0 + 1);
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fy) * 2 - 1;
}

/** Value noise in three dimensions, in -1..1. */
export function noise3(x, y, z, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const z0 = Math.floor(z);
  const fx = fade(x - x0);
  const fy = fade(y - y0);
  const fz = fade(z - z0);
  const sx = seed * 0.013;
  const n = (dx, dy, dz) => hash3(x0 + dx + sx, y0 + dy, z0 + dz);
  const x00 = lerp(n(0, 0, 0), n(1, 0, 0), fx);
  const x10 = lerp(n(0, 1, 0), n(1, 1, 0), fx);
  const x01 = lerp(n(0, 0, 1), n(1, 0, 1), fx);
  const x11 = lerp(n(0, 1, 1), n(1, 1, 1), fx);
  return lerp(lerp(x00, x10, fy), lerp(x01, x11, fy), fz) * 2 - 1;
}

/** Fractal sums of value noise: rolling ground and cave hollows. */
export function fbm2(x, y, octaves, seed) {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    sum += noise2(x, y, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    x *= 2.03;
    y *= 2.03;
  }
  return sum / norm;
}

export function fbm3(x, y, z, octaves, seed) {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    sum += noise3(x, y, z, seed + i * 17) * amp;
    norm += amp;
    amp *= 0.5;
    x *= 2.07;
    y *= 2.07;
    z *= 2.07;
  }
  return sum / norm;
}

/** A small stable hash for per-block shade jitter and texture speckles. */
export function hashCell(x, y, z) {
  let h = Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(z | 0, 83492791);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}
