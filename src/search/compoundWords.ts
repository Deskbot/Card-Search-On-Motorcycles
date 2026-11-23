import { WordSpan } from "./text.ts"
import { Searchable } from "./types.ts"

/** Shortest part a compound word may be split into, so that words like "a" and "of" don't cause spurious splits. */
const MIN_SPLIT_PART_LENGTH = 3

/** Most letters the two parts of a compound word may share where they meet, e.g. the "ma" in "ojama" + "magic". */
const MAX_SPLIT_OVERLAP = 2

/**
 * One way of reading a compound word as two words, e.g. "linkuriboh" as "link" + "kuriboh" sharing 1 letter.
 */
export type CompoundSplit = {
  left: string
  right: string
  /** How many letters the end of the left part and the start of the right part share. */
  overlap: number
}

/**
 * Collects the words that appear as a single word (or a single hyphenated part) in any card name.
 * These are the words a compound word may be split into.
 */
export function singleWordVocabulary(cards: Iterable<Searchable>): Set<string> {
  const vocabulary = new Set<string>()
  for (const card of cards) {
    for (const [word, spans] of Object.entries(card.wordSpans)) {
      if (spans.some((span) => span.end - span.start === 1)) {
        vocabulary.add(word)
      }
    }
  }
  return vocabulary
}

/**
 * Finds every way to read a word as two words from the vocabulary.
 * The parts may share a few letters where they meet, as game names often do, e.g. "link" + "kuriboh" = "linkuriboh".
 * A word that is only partly made of known words (e.g. "simoon", where "sim" is not a word) has no splits.
 */
export function findCompoundSplits(word: string, vocabulary: Set<string>): CompoundSplit[] {
  const splits: CompoundSplit[] = []

  for (let leftEnd = MIN_SPLIT_PART_LENGTH; leftEnd < word.length; leftEnd++) {
    const left = word.slice(0, leftEnd)
    if (!vocabulary.has(left)) {
      continue
    }

    // The right part may start up to MAX_SPLIT_OVERLAP letters before the left part ends.
    for (let overlap = 0; overlap <= MAX_SPLIT_OVERLAP; overlap++) {
      const right = word.slice(leftEnd - overlap)
      if (right.length >= MIN_SPLIT_PART_LENGTH && vocabulary.has(right)) {
        splits.push({ left, right, overlap })
      }
    }
  }

  return splits
}

/**
 * Treats compound words such as "doomcaliber" as if they were hyphenated ("doom-caliber"),
 * when both parts are words found elsewhere in card names. @see findCompoundSplits
 * This lets a query that separates the parts ("doom caliber") match each part as a whole word.
 * Only the word spans change: initials and word count stay as they are, so "dk" still finds "Doomcaliber Knight".
 * @returns The number of splits added
 */
export function addCompoundWordSplits(card: Searchable, vocabulary: Set<string>): number {
  const additions: WordSpan[] = []

  for (const [word, spans] of Object.entries(card.wordSpans)) {
    for (const span of spans) {
      if (span.end - span.start !== 1) {
        continue
      }

      for (const { left, right } of findCompoundSplits(word, vocabulary)) {
        // Both parts sit within the one word position, so split it in half.
        // This keeps the parts in order for ordered match scoring, without shifting the positions of later words.
        const middle = span.start + 0.5
        additions.push({ word: left, start: span.start, end: middle })
        additions.push({ word: right, start: middle, end: span.end })
      }
    }
  }

  for (const addition of additions) {
    card.wordSpans[addition.word] ??= []
    card.wordSpans[addition.word].push(addition)
  }

  // Each split adds two parts.
  return additions.length / 2
}
