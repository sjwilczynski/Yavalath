/**
 * mulberry32 — a fast, seeded 32-bit PRNG.
 * Returns a factory that, given a seed, produces a `() => number` function
 * whose output is in [0, 1) (like Math.random).
 */
export function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return function (): number {
    s = (s + 0x6d2b79f5) >>> 0;
    let z = Math.imul(s ^ (s >>> 15), 1 | s);
    z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) >>> 0;
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}
