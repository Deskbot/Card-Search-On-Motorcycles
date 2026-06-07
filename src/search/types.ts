import { getWordSpans, initialise, normalise, WordSpans } from "./text.ts"

export type Searchable = {
  id: number
  name: string
  norm: string
  initials: string
  wordSpans: WordSpans

  /**
   * Possibly different to the size of the set of words because the words can
   * include hyphenated and non-hyphenated versions of the same word.
   */
  wordCount: number
}

export type SerializableSearchable<TCard extends Searchable> = TCard

export function newSearchable(id: number, name: string): Searchable {
  name = name.trim()

  if (name.length === 0) {
    throw new Error(`Invalid card data: expected ${name} to be non-empty string.`)
  }

  if (!Number.isFinite(id)) {
    throw new Error(`Invalid card data: expected id to be a finite number.`)
  }

  const norm = normalise(name)
  const initials = initialise(name)
  const wordCount = initials.length
  const wordSpans = getWordSpans(name)

  return {
    id,
    name,
    norm,
    initials,
    wordSpans,
    wordCount,
  }
}
