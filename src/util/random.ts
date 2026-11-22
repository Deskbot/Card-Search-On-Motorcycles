/**
 * Creates a seeded pseudo-random number generator (mulberry32).
 * The same seed always produces the same sequence, which keeps anything built from it repeatable.
 * Not suitable for anything security sensitive.
 * @param seed Any 32-bit integer
 * @returns A function returning numbers in the range [0, 1), like Math.random
 */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
