import { initialise, normalise } from "./text.ts"
import { generateWordSpans, WordSpans } from "./word-spans.ts"

/**
 * The card data a searchable is made from.
 */
export type CardName = {
  id: number
  name: string
}

export type Searchable = CardName & {
  norm: string
  initials: string
  wordSpans: WordSpans

  /**
   * Possibly different to the size of the set of words because the words can
   * include hyphenated and non-hyphenated versions of the same word.
   */
  wordCount: number
}

/**
 * Makes a card name, trimming the name.
 * @throws If the name is blank or the id is not a finite number.
 */
export function newCardName(id: number, name: string): CardName {
  name = name.trim()

  if (name.length === 0) {
    throw new Error(`Invalid card data: expected card ${id} to have a non-empty name.`)
  }

  if (!Number.isFinite(id)) {
    throw new Error(`Invalid card data: expected id to be a finite number.`)
  }

  return { id, name }
}

export function newSearchable(cardId: number, cardName: string): Searchable {
  const { id, name } = newCardName(cardId, cardName)

  const norm = normalise(name)
  const initials = initialise(name)
  const wordCount = initials.length
  const wordSpans = generateWordSpans(name)

  return {
    id,
    name,
    norm,
    initials,
    wordSpans,
    wordCount,
  }
}
