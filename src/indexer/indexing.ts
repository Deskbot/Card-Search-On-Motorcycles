// do not rename this file to index.ts

import { BKTree, deserializeBKTree, SerializableBKTree, serializeBKTree } from "../search/bkTree.ts"
import { Searchable } from "../search/searchable.ts"
import { Trie } from "../search/trie.ts"

/**
 * The version of the index file format and of how the index is built.
 * Increase it whenever either changes (e.g. how card names are split into words), so that indexes built before the
 * change are rebuilt rather than used.
 */
export const INDEX_FILE_VERSION = 1

export type IndexFile = {
  /** @see INDEX_FILE_VERSION */
  version: number
  cards: Record<number, Searchable>
  exact: Record<string, number[]>
  initials: Record<string, number[]>
  words: Record<string, number[]>
  ngrams: Record<string, number[]>
  wordTree: SerializableBKTree
  wordTrie: Trie
}

/**
 * A search index. Built on the backend with buildCardIndex (see src/indexer), then searched anywhere, including browsers.
 */
export type Index = {
  cards: Map<number, Searchable>
  exact: Map<string, Searchable[]>
  initials: Map<string, Searchable[]>
  words: Map<string, Searchable[]>
  ngrams: Map<string, Searchable[]>
  wordTree: BKTree
  wordTrie: Trie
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
    version: INDEX_FILE_VERSION,
    cards: cardsObj,
    exact: exactObj,
    initials: initialsObj,
    words: wordsObj,
    ngrams: ngramsObj,
    wordTree: serializeBKTree(index.wordTree),
    wordTrie: index.wordTrie,
  }
}

/**
 * @throws If the index file was built by a different version. @see INDEX_FILE_VERSION
 */
export function deserializeIndex(indexCache: IndexFile): Index {
  if (indexCache.version !== INDEX_FILE_VERSION) {
    throw new Error(
      `Expected an index file of version ${INDEX_FILE_VERSION}, but it was ${indexCache.version}. Rebuild the index.`,
    )
  }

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
