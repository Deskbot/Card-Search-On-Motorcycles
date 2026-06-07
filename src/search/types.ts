import { getWordSpans, initialise, normalise, tokenise, WordSpans } from "./text.ts"

export type Searchable = {
  id: number
  name: string
  norm: string
  initials: string
  words: Set<string>
  wordSpans: WordSpans

  /**
   * Possibly different to the size of the set of words because the words can
   * include hyphenated and non-hyphenated versions of the same word.
   */
  wordCount: number
}

export type SerializableSearchableCard<TCard extends Searchable> =
  & Omit<TCard, "words">
  & {
    words: string[]
  }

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
  const words = new Set(tokenise(name))

  return {
    id,
    name,
    norm,
    initials,
    words,
    wordSpans,
    wordCount,
  }
}
