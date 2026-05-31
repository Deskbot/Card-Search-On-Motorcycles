import { initialise, normalise, tokenise } from "../search/text.ts"

export type SearchableCard = {
  id: number
  name: string
  norm: string
  initials: string
  words: Set<string>
  /**
   * Possibly different to the size of the set of words because the words can
   * include hyphenated and non-hyphenated versions of the same word.
   */
  wordCount: number
}

export type SerializableSearchableCard<TCard extends SearchableCard> =
  & Omit<TCard, "words">
  & {
    words: string[]
  }

export function prepareSearchableCard<TCard extends { id: number; name: string }>(card: TCard,)
  : TCard & SearchableCard
{
  const name = card.name.trim()
  const id = card.id

  if (name.length === 0) {
    throw new Error(
      `Invalid card data: expected ${card.name} to be non-empty string.`,
    )
  }

  if (!Number.isFinite(id)) {
    throw new Error(`Invalid card data: expected id to be a finite number.`)
  }

  const norm = normalise(name)
  const initials = initialise(name)
  const wordCount = initials.length
  const words = new Set(tokenise(name))

  return {
    ...card,
    id,
    name,
    norm,
    initials,
    words,
    wordCount,
  }
}
