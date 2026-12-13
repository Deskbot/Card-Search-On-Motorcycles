import { Searchable } from "../search/searchable.ts"
import { tokenise, } from "../search/text.ts"
import { WordSpans, addWordSpan } from "../search/word-spans.ts"
import { englishDictionary } from "./dictionary.ts"

/** Shortest part a compound word may be split into, so that words like "a" and "of" don't cause spurious splits. */
const MIN_SPLIT_PART_LENGTH = 3

/** Most letters the two parts of a compound word may share where they meet, e.g. the "ma" in "ojama" + "magic". */
const MAX_SPLIT_OVERLAP = 2

/**
 * Shortest part allowed when the parts share letters.
 * Short parts make spurious overlaps easy to find, e.g. "bal" + "all" for "ball", or "far" + "arm" for "farm".
 */
const MIN_OVERLAPPING_PART_LENGTH = 4

/**
 * Most card names a word may appear in for it to be split with shared letters.
 * Game portmanteaus such as "linkuriboh" are usually unique to one card, while ordinary words that happen to overlap,
 * such as "terror" ("ter" + "error") or "unleashed" ("unleash" + "shed"), appear in many.
 */
const MAX_OVERLAPPING_WORD_CARD_COUNT = 1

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
 * Shortest part allowed when the part is only known from the English dictionary.
 * The dictionary has many short words (e.g. "ion", "ant", "her") that would otherwise split game words spuriously.
 */
const MIN_DICTIONARY_PART_LENGTH = 4

/**
 * Words that appear as a single word (or a single hyphenated part) in any card name,
 * with the number of card names each appears in.
 */
export type Vocabulary = Map<string, number>

/**
 * The words a compound word may be split into.
 */
export type KnownWords = {
  /** Words in card names, with how many card names each appears in. */
  cardWords: Vocabulary
  /**
   * Words of the card game that the English dictionary lacks, e.g. "watt", which never appears on its own in a card name.
   * Unlike dictionary words, they may be split themselves, and may be shorter parts of a compound word.
   */
  additionalWords: Set<string>
  /**
   * Common English words, e.g. "tuna". Words that are themselves in the dictionary are never split,
   * so ordinary words such as "farm" ("far" + "arm") or "password" ("pass" + "sword") stay whole.
   */
  dictionary: Set<string>
}

/**
 * Collects the words that appear as a single word (or a single hyphenated part) in any card name.
 */
export function singleWordVocabulary(cards: Iterable<Searchable>): Vocabulary {
  const vocabulary: Vocabulary = new Map()
  for (const card of cards) {
    for (const [word, spans] of Object.entries(card.wordSpans)) {
      if (spans.some((span) => span.end - span.start === 1)) {
        vocabulary.set(word, (vocabulary.get(word) ?? 0) + 1)
      }
    }
  }
  return vocabulary
}

/**
 * Whether a part of a compound word is a known word, and long enough for where it is known from.
 */
function isKnownPart(part: string, knownWords: KnownWords, minLength: number): boolean {
  if (part.length < minLength) {
    return false
  }
  if (knownWords.cardWords.has(part) || knownWords.additionalWords.has(part)) {
    return true
  }
  return part.length >= MIN_DICTIONARY_PART_LENGTH && knownWords.dictionary.has(part)
}

/**
 * Finds every way to read a word as two known words.
 * The parts may share a few letters where they meet, as game names often do, e.g. "link" + "kuriboh" = "linkuriboh".
 * A word that is only partly made of known words (e.g. "simoon", where "sim" is not a word) has no splits,
 * and neither does a word that is itself an English dictionary word.
 * Shared letters are only allowed for rare words with longer parts, as they otherwise find many spurious splits.
 */
export function findCompoundSplits(word: string, knownWords: KnownWords): CompoundSplit[] {
  if (knownWords.dictionary.has(word)) {
    return []
  }

  const splits: CompoundSplit[] = []
  const overlapAllowed = (knownWords.cardWords.get(word) ?? 0) <= MAX_OVERLAPPING_WORD_CARD_COUNT

  for (let leftEnd = MIN_SPLIT_PART_LENGTH; leftEnd < word.length; leftEnd++) {
    const left = word.slice(0, leftEnd)
    if (!isKnownPart(left, knownWords, MIN_SPLIT_PART_LENGTH)) {
      continue
    }

    // The right part may start up to MAX_SPLIT_OVERLAP letters before the left part ends.
    const maxOverlap = overlapAllowed && left.length >= MIN_OVERLAPPING_PART_LENGTH ? MAX_SPLIT_OVERLAP : 0
    for (let overlap = 0; overlap <= maxOverlap; overlap++) {
      const right = word.slice(leftEnd - overlap)
      const minRightLength = overlap === 0 ? MIN_SPLIT_PART_LENGTH : MIN_OVERLAPPING_PART_LENGTH
      if (isKnownPart(right, knownWords, minRightLength)) {
        splits.push({ left, right, overlap })
      }
    }
  }

  // Splits that share letters are only a fallback for words with no clean split. Otherwise a plural "s" shared between
  // the parts produces junk alongside the clean split, e.g. "lakes" + "side" next to "lake" + "side".
  const cleanSplits = splits.filter((split) => split.overlap === 0)
  return cleanSplits.length > 0 ? cleanSplits : splits
}

/**
 * Treats compound words such as "doomcaliber" as if they were hyphenated ("doom-caliber"),
 * when both parts are known words. @see findCompoundSplits
 * This lets a query that separates the parts ("doom caliber") match each part as a whole word.
 * Only the word spans change: initials and word count stay as they are, so "dk" still finds "Doomcaliber Knight".
 * @returns The spans of the parts, to merge into the card's word spans. The card itself is left unchanged.
 */
export function compoundWordSpans(card: Searchable, knownWords: KnownWords): WordSpans {
  const additions: WordSpans = {}

  for (const [word, spans] of Object.entries(card.wordSpans)) {
    for (const span of spans) {
      if (span.end - span.start !== 1) {
        continue
      }

      for (const { left, right } of findCompoundSplits(word, knownWords)) {
        // Both parts sit within the one word position, so split it in half.
        // This keeps the parts in order for ordered match scoring, without shifting the positions of later words.
        const middle = span.start + 0.5
        addWordSpan(additions, { word: left, start: span.start, end: middle })
        addWordSpan(additions, { word: right, start: middle, end: span.end })
      }
    }
  }

  return additions
}

/**
 * Gathers the words compound words may be split into: words in card names, additional words,
 * and the English dictionary.
 * @param additionalWords Words or names, e.g. "Watt" or "Elemental HERO". Each is split into words as card names are.
 */
export function buildKnownWords(cards: Iterable<Searchable>, additionalWords: Iterable<string>): KnownWords {
  const additionalTokens = new Set<string>()
  for (const entry of additionalWords) {
    for (const word of tokenise(entry)) {
      additionalTokens.add(word)
    }
  }

  return {
    cardWords: singleWordVocabulary(cards),
    additionalWords: additionalTokens,
    dictionary: englishDictionary(),
  }
}
