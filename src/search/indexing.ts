// do not rename this file to index.ts

import { BKTree, buildBKTree, deserializeBKTree, SerializableBKTree, serializeBKTree } from "./bkTree.ts"
import { generateNgrams } from "./ngrams.ts"
import { NGRAM_SIZE } from "./search-config.ts"
import { buildTrie, Trie } from "./trie.ts"
import { WordSpan } from "./text.ts"
import { Searchable } from "./types.ts"

export type IndexFile = {
  cards: Record<number, Searchable>
  exact: Record<string, number[]>
  initials: Record<string, number[]>
  words: Record<string, number[]>
  ngrams: Record<string, number[]>
  wordTree: SerializableBKTree
  wordTrie: Trie
}

export type Index = {
  cards: Map<number, Searchable>
  exact: Map<string, Searchable[]>
  initials: Map<string, Searchable[]>
  words: Map<string, Searchable[]>
  ngrams: Map<string, Searchable[]>
  wordTree: BKTree
  wordTrie: Trie
}

export function buildCardIndex(cardsData: Iterable<Searchable>): Index {
  const exact = new Map<string, Searchable[]>()
  const initials = new Map<string, Searchable[]>()
  const words = new Map<string, Searchable[]>()
  const ngrams = new Map<string, Searchable[]>()
  const allWords = new Set<string>()
  const cards: Map<number, Searchable> = new Map()

  // Compound words can only be split once we know the vocabulary of every card name.
  const cardList = [...cardsData]
  const vocabulary = singleWordVocabulary(cardList)
  let splitCount = 0
  for (const card of cardList) {
    splitCount += addCompoundWordSplits(card, vocabulary)
  }
  console.debug(`[Compound words] ${splitCount} splits added`)

  for (const card of cardList) {
    const exactList = exact.get(card.norm) ?? []
    exactList.push(card)
    exact.set(card.norm, exactList)

    const initialsList = initials.get(card.initials) ?? []
    initialsList.push(card)
    initials.set(card.initials, initialsList)

    for (const word in card.wordSpans) {
      const wordList = words.get(word) ?? []
      wordList.push(card)
      words.set(word, wordList)
      allWords.add(word)
    }

    // Generate character n-grams from normalized name.
    const nameNgrams = generateNgrams(card.norm, NGRAM_SIZE)
    for (const ngram of nameNgrams) {
      const ngramList = ngrams.get(ngram) ?? []
      ngramList.push(card)
      ngrams.set(ngram, ngramList)
    }

    cards.set(card.id, card)
  }

  return {
    cards,
    exact,
    initials,
    words,
    ngrams,
    wordTree: buildBKTree(allWords),
    wordTrie: buildTrie(allWords),
  }
}

/** Shortest part a compound word may be split into, so that words like "a" and "of" don't cause spurious splits. */
const MIN_SPLIT_PART_LENGTH = 3

/** Most letters the two parts of a compound word may share where they meet, e.g. the "ma" in "ojama" + "magic". */
const MAX_SPLIT_OVERLAP = 2

/**
 * Collects the words that appear as a single word (or a single hyphenated part) in any card name.
 */
function singleWordVocabulary(cards: Searchable[]): Set<string> {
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
 * Treats compound words such as "doomcaliber" as if they were hyphenated ("doom-caliber"),
 * when both parts are words found elsewhere in card names. The parts may share a few letters where they meet,
 * e.g. "linkuriboh" is "link" + "kuriboh".
 * This lets a query that separates the parts ("doom caliber") match each part as a whole word.
 * Only the word spans change: initials and word count stay as they are, so "dk" still finds "Doomcaliber Knight".
 * @returns The number of splits added
 */
function addCompoundWordSplits(card: Searchable, vocabulary: Set<string>): number {
  const additions: WordSpan[] = []

  for (const [word, spans] of Object.entries(card.wordSpans)) {
    for (const span of spans) {
      if (span.end - span.start !== 1) {
        continue
      }

      // Each pair of parts is only added once, even if more than one overlap produces it.
      const pairsAdded = new Set<string>()

      for (let leftEnd = MIN_SPLIT_PART_LENGTH; leftEnd < word.length; leftEnd++) {
        const left = word.slice(0, leftEnd)
        if (!vocabulary.has(left)) {
          continue
        }

        // Game names often share letters where two words meet, e.g. "link" + "kuriboh" = "linkuriboh",
        // so the right part may start up to MAX_SPLIT_OVERLAP letters before the left part ends.
        for (let overlap = 0; overlap <= MAX_SPLIT_OVERLAP; overlap++) {
          const right = word.slice(leftEnd - overlap)
          if (right.length < MIN_SPLIT_PART_LENGTH || !vocabulary.has(right)) {
            continue
          }

          const pair = `${left}|${right}`
          if (pairsAdded.has(pair)) {
            continue
          }
          pairsAdded.add(pair)

          // Both parts sit within the one word position, so split it in half.
          // This keeps the parts in order for ordered match scoring, without shifting the positions of later words.
          const middle = span.start + 0.5
          additions.push({ word: left, start: span.start, end: middle })
          additions.push({ word: right, start: middle, end: span.end })
        }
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

export function serializeIndex(index: Index): IndexFile {
  const { exact, initials, words, ngrams, cards } = index

  const cardIndex = new Map<Searchable, number>()
  cards.forEach((card, idx) => cardIndex.set(card, idx))

  function getIndexOrThrow(card: Searchable): number {
    const idx = cardIndex.get(card)
    if (idx === undefined) {
      throw new Error(`Card not found in index cache: ${card.name}`)
    }
    return idx
  }

  const cardsObj: IndexFile["cards"] = {}
  for (const [id, card] of cards.entries()) {
    cardsObj[id] = card
  }

  const exactObj: IndexFile["exact"] = {}
  for (const [norm, cardList] of exact.entries()) {
    exactObj[norm] = cardList.map(getIndexOrThrow)
  }

  const initialsObj: IndexFile["initials"] = {}
  for (const [key, cardList] of initials.entries()) {
    initialsObj[key] = cardList.map(getIndexOrThrow)
  }

  const wordsObj: IndexFile["words"] = {}
  for (const [word, cardList] of words.entries()) {
    wordsObj[word] = cardList.map(getIndexOrThrow)
  }

  const ngramsObj: IndexFile["ngrams"] = {}
  for (const [ngram, cardList] of ngrams.entries()) {
    ngramsObj[ngram] = cardList.map(getIndexOrThrow)
  }

  return {
    cards: cardsObj,
    exact: exactObj,
    initials: initialsObj,
    words: wordsObj,
    ngrams: ngramsObj,
    wordTree: serializeBKTree(index.wordTree),
    wordTrie: index.wordTrie,
  }
}

export function deserializeIndex(indexCache: IndexFile): Index {
  const cards = new Map<number, Searchable>()

  for (const idStr in indexCache.cards) {
    const id = parseInt(idStr)
    const card = indexCache.cards[id]
    cards.set(id, card)
  }

  function getByIdOrThrow(id: number): Searchable {
    const s = cards.get(id)
    if (s === undefined) {
      throw new Error(`Card with id ${id} not found when deserializing the index`)
    }
    return s
  }

  const exact = new Map<string, Searchable[]>()
  for (const [key, indexes] of Object.entries(indexCache.exact)) {
    exact.set(key, indexes.map(getByIdOrThrow))
  }
  const initials = new Map<string, Searchable[]>()
  if (typeof indexCache.initials === "object" && indexCache.initials !== null) {
    for (const [key, indexes] of Object.entries(indexCache.initials)) {
      initials.set(key, indexes.map(getByIdOrThrow))
    }
  }
  const words = new Map<string, Searchable[]>()
  for (const [word, indexes] of Object.entries(indexCache.words)) {
    words.set(word, indexes.map(getByIdOrThrow))
  }
  const ngrams = new Map<string, Searchable[]>()
  if (typeof indexCache.ngrams === "object" && indexCache.ngrams !== null) {
    for (const [ngram, indexes] of Object.entries(indexCache.ngrams)) {
      ngrams.set(ngram, indexes.map(getByIdOrThrow))
    }
  }
  const wordTree = deserializeBKTree(indexCache.wordTree)
  const wordTrie = indexCache.wordTrie

  return { cards, exact, initials, words, ngrams, wordTree, wordTrie }
}
