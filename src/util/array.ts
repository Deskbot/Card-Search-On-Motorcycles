/**
 * Shuffles the array in place (Fisher–Yates).
 * @param random Source of random numbers in the range [0, 1). Pass a seeded generator for a repeatable order.
 */
export function shuffle(arr: string[], random: () => number = Math.random): string[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}
