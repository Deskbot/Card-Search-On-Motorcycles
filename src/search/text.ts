/**
 * A word and its start and end position within the string.
 * If a word is hyphenated, its start and end will span multiple other words.
 */
export type WordSpan = {
  word: string
  start: number
  end: number
}

/**
 * Record of words to spans for that word in the card name.
*/
// This is an object rather than a map because it should be faster as we have a small number of keys.
export type WordSpans = {
  [word: string]: WordSpan[]
}

/**
 * The spans of a word, or undefined if the word isn't in them.
 * Word spans are plain objects, so a word such as "constructor" would otherwise find an inherited member of Object.
 * Look words up with this (or Object.hasOwn) rather than by indexing.
 */
export function spansOfWord(spans: WordSpans, word: string): WordSpan[] | undefined {
  return Object.hasOwn(spans, word) ? spans[word] : undefined
}

/**
 * Adds a span to the spans of its word. @see spansOfWord
 */
export function addWordSpan(spans: WordSpans, span: WordSpan): void {
  if (Object.hasOwn(spans, span.word)) {
    spans[span.word].push(span)
  } else {
    spans[span.word] = [span]
  }
}

/**
 * Combines two sets of word spans into a new one, leaving both unchanged.
 */
export function mergeWordSpans(a: WordSpans, b: WordSpans): WordSpans {
  const merged: WordSpans = {}
  for (const spans of [a, b]) {
    for (const wordSpans of Object.values(spans)) {
      for (const span of wordSpans) {
        addWordSpan(merged, span)
      }
    }
  }
  return merged
}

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

export function normalise(text: string): string {
  // Normalize text to a simple lowercase token space for comparison.
  return text
    .toLowerCase()
    .normalize("NFKD")
    // Decompose accents and then remove combining marks so characters like
    // ü become u instead of splitting into "u" and a separate combining mark.
    .replace(/\p{M}/gu, "")
    // allow names like P.U.N.K. to be searched as "punk"
    // allow names like D/D/D to be searched as "ddd"
    // don't treat apostrophes as a word break
    .replace(/[.'/]/g, "")
    // non-alphanumeric characters break words
    // don't treat hyphens as a word break, if we don't want hyphens, they need to be sanitised out of the input to this function
    .replace(/[^a-z0-9-]+/g, " ")
    .trim()
}

/**
 * Normalise input and split into words, including hyphenated words as whole and separate words.
 * Multi-hyphen words also include sub-combinations (e.g. "a-b-c" adds "ab" and "bc").
 */
export function tokenise(text: string): string[] {
  const allWords = new Set<string>()

  // Add sub-combinations for multi-hyphen words
  for (const chunk of wordise(normalise(text))) {
    const parts = chunk.split("-").filter(Boolean)

    for (let i = 0; i < parts.length; i++) {
      for (let j = i; j < parts.length; j++) {
        allWords.add(parts.slice(i, j + 1).join(""))
      }
    }
  }

  return [...allWords]
}

/**
 * Normalise input and split into words. Hyphens are treated as word breaks.
 */
export function tokeniseOrdered(text: string): string[] {
  return wordiseSplitHyphens(normalise(text))
}

/**
 * Splits a string into a list of word spans.
 * Counts hyphenated words both as a single word and as separate words.
 */
export function getWordSpans(text: string): WordSpans {
  const spans: WordSpans = {}
  let position = 0

  for (const chunk of wordise(normalise(text))) {
    const parts = chunk.split("-").filter(Boolean)
    if (parts.length === 0) {
      continue
    }

    // Generate spans for all sub-combinations of consecutive parts.
    // e.g. "a-b-c" produces "a", "b", "c", "ab", "bc", "abc"
    for (let i = 0; i < parts.length; i++) {
      for (let j = i; j < parts.length; j++) {
        const word = parts.slice(i, j + 1).join("")
        addWordSpan(spans, {
          word,
          start: position + i,
          end: position + j + 1,
        })
      }
    }

    position += parts.length
  }

  return spans
}

/**
 * Gets the initials of the words in the given text.
 * Treats hyphens as word breaks.
 */
export function initialise(text: string): string {
  return wordiseSplitHyphens(text)
    .map(word => normalise(word)[0])
    .join("")
}

/**
 * Splits a string into words by spaces
 */
function wordise(text: string): string[] {
  return text.split(" ")
    .map(word => word.trim())
    .filter(Boolean)
}

/**
 * Splits a string into words counting spaces and hyphens as word breaks.
 */
function wordiseSplitHyphens(text: string): string[] {
  return text.split(/[ -]/g)
    .map(word => word.trim())
    .filter(Boolean)
}
