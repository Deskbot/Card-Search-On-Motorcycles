
/**
 * Two rows of working space shared by every edit distance calculation.
 * The calculations run very often (once per BK-tree node visited), so allocating new rows each time creates a lot of
 * short-lived garbage, and the resulting garbage collection pauses make search times uneven.
 * Sharing is safe because the calculations are synchronous and never call each other.
 */
let sharedRowA = new Int32Array(64)
let sharedRowB = new Int32Array(64)

/**
 * Makes sure the shared rows can hold a row for a string of the given length.
 * @param length The length of the string the rows are indexed by
 */
function ensureRowCapacity(length: number) {
  const required = length + 1
  if (sharedRowA.length < required) {
    const size = Math.max(required, sharedRowA.length * 2)
    sharedRowA = new Int32Array(size)
    sharedRowB = new Int32Array(size)
  }
}

export function levenshtein(a: string, b: string): number {
  const aLength = a.length
  const bLength = b.length
  ensureRowCapacity(bLength)
  let previous = sharedRowA
  let current = sharedRowB

  for (let j = 0; j <= bLength; j++) {
    previous[j] = j
  }

  for (let i = 1; i <= aLength; i++) {
    current[0] = i
    for (let j = 1; j <= bLength; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + cost,
      )
    }

    const temp = previous
    previous = current
    current = temp
  }

  return previous[bLength]
}

/**
 * Find the edit distance between two strings, but stop calculating if the distance exceeds maxDistance.
 * @param a The first string
 * @param b The second string
 * @param maxDistance The maximum edit distance to consider
 * @returns The edit distance between the two strings, or the max distance +1 if over the max distance.
 */
export function boundedLevenshtein(a: string, b: string, maxDistance: number): number {
  const aLength = a.length
  const bLength = b.length
  const overMaxDistance = maxDistance + 1

  if (Math.abs(aLength - bLength) > maxDistance) {
    return overMaxDistance
  }

  ensureRowCapacity(bLength)
  let previous = sharedRowA
  let current = sharedRowB

  for (let j = 0; j <= bLength; j++) {
    previous[j] = j
  }

  for (let i = 1; i <= aLength; i++) {
    current[0] = i
    const start = Math.max(1, i - maxDistance)
    const end = Math.min(bLength, i + maxDistance)
    let rowMin = overMaxDistance

    for (let j = 1; j < start; j++) {
      current[j] = overMaxDistance
    }

    for (let j = start; j <= end; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      const deletion = previous[j] + 1
      const insertion = current[j - 1] + 1
      const substitution = previous[j - 1] + cost
      const value = Math.min(deletion, insertion, substitution)
      current[j] = value
      rowMin = Math.min(rowMin, value)
    }

    for (let j = end + 1; j <= bLength; j++) {
      current[j] = overMaxDistance
    }

    if (rowMin > maxDistance) {
      return overMaxDistance
    }

    const temp = previous
    previous = current
    current = temp
  }

  const distance = previous[bLength]
  return distance <= maxDistance ? distance : overMaxDistance
}
