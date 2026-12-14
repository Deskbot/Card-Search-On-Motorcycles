import {
  MAX_COMPOUND_SHARED_LETTERS,
  MIN_COMPOUND_PART_LENGTH,
  MIN_COMPOUND_WITH_OVERLAP_PART_LENGTH,
  MIN_DICTIONARY_COMPOUND_PART_LENGTH,
} from "../config.ts"
import { Searchable } from "../search/searchable.ts"
import { tokenise } from "../search/text.ts"
import { addWordSpan, oneWordSpans, WordSpans } from "../search/word-spans.ts"
import { englishDictionary } from "./dictionary.ts"

/**
 * One way of reading a compound word as two words, e.g. "linkuriboh" as "link" + "kuriboh".
 * The parts may share letters where they meet, here the "k".
 */
export type CompoundSplit = {
  left: string
  right: string
}

/**
 * The words a compound word may be split into.
 */
export type KnownWords = {
  /** Words used by the card game: those in card names, and any additional words such as "watt". */
  gameWords: Set<string>
  /**
   * Common English words, e.g. "tuna". Words that are themselves in the dictionary are never split,
   * so ordinary words such as "farm" ("far" + "arm") or "password" ("pass" + "sword") stay whole.
   */
  dictionary: Set<string>
}

/**
 * Gathers the words compound words may be split into.
 * @param additionalWords Words or names of the game that needn't appear alone in any card name, e.g. "Watt" or
 * "Elemental HERO". Each is split into words as card names are.
 */
export function buildKnownWords(cards: Iterable<Searchable>, additionalWords: Iterable<string>): KnownWords {
  const gameWords = new Set<string>()
  for (const card of cards) {
    for (const { word } of oneWordSpans(card.wordSpans)) {
      gameWords.add(word)
    }
  }
  for (const entry of additionalWords) {
    for (const word of tokenise(entry)) {
      gameWords.add(word)
    }
  }

  return { gameWords, dictionary: englishDictionary() }
}

/**
 * Finds every way to read a word as two known words.
 * A word that is only partly made of known words (e.g. "simoon", where "sim" is not a word) has no splits,
 * and neither does a word that is itself an English dictionary word.
 */
export function findCompoundSplits(word: string, knownWords: KnownWords): CompoundSplit[] {
  if (knownWords.dictionary.has(word)) {
    return []
  }

  // Splits that share letters are only a fallback for words with no clean split. Otherwise a plural "s" shared between
  // the parts produces junk alongside the clean split, e.g. "lakes" + "side" next to "lake" + "side".
  const cleanSplits = splitsSharing(word, 0, MIN_COMPOUND_PART_LENGTH, knownWords)
  if (cleanSplits.length > 0) {
    return cleanSplits
  }

  const sharedSplits: CompoundSplit[] = []
  for (let shared = 1; shared <= MAX_COMPOUND_SHARED_LETTERS; shared++) {
    sharedSplits.push(...splitsSharing(word, shared, MIN_COMPOUND_WITH_OVERLAP_PART_LENGTH, knownWords))
  }
  return sharedSplits
}

/**
 * Finds the ways to read a word as two known words that share the given number of letters.
 * @param minLength The shortest either word may be.
 */
function splitsSharing(word: string, shared: number, minLength: number, knownWords: KnownWords): CompoundSplit[] {
  const splits: CompoundSplit[] = []
  for (let leftEnd = minLength; leftEnd < word.length; leftEnd++) {
    const left = word.slice(0, leftEnd)
    const right = word.slice(leftEnd - shared)
    if (isKnownPart(left, minLength, knownWords) && isKnownPart(right, minLength, knownWords)) {
      splits.push({ left, right })
    }
  }
  return splits
}

/**
 * Whether a part of a compound word is a known word, and long enough to be trusted.
 */
function isKnownPart(part: string, minLength: number, knownWords: KnownWords): boolean {
  if (part.length < minLength) {
    return false
  }
  return knownWords.gameWords.has(part)
    || (part.length >= MIN_DICTIONARY_COMPOUND_PART_LENGTH && knownWords.dictionary.has(part))
}

/**
 * Treats compound words such as "doomcaliber" as if they were hyphenated ("doom-caliber"),
 * when both parts are known words. @see findCompoundSplits
 * This lets a query for the parts ("caliber", "kuriboh link") match them as whole words.
 * Only the word spans change: initials and word count stay as they are, so "dk" still finds "Doomcaliber Knight".
 * @returns The spans of the parts, to merge into the card's word spans. The card itself is left unchanged.
 */
export function compoundWordSpans(card: Searchable, knownWords: KnownWords): WordSpans {
  const additions: WordSpans = {}

  for (const { word, start, end } of oneWordSpans(card.wordSpans)) {
    for (const { left, right } of findCompoundSplits(word, knownWords)) {
      // Both parts sit within the one word position, so split it in half.
      // This keeps the parts in order for ordered match scoring, without shifting the positions of later words.
      const middle = start + 0.5
      addWordSpan(additions, { word: left, start, end: middle })
      addWordSpan(additions, { word: right, start: middle, end })
    }
  }

  return additions
}
