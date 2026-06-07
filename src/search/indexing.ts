// do not rename this file to index.ts

import { BKTree, BKTreeNode, buildBKTree } from "./bkTree.ts"
import { generateNgrams } from "./ngrams.ts"
import { NGRAM_SIZE } from "./search-config.ts"
import { buildTrie, Trie } from "./trie.ts"
import { Searchable, SerializableSearchableCard } from "./types.ts"

export type IndexFile<TCard extends Searchable = Searchable> = {
  version: 2
  fetchedAt: string
  exact: Record<string, number[]>
  initials: Record<string, number[]>
  words: Record<string, number[]>
  ngrams: Record<string, number[]>
  wordTree: SerializableBKTree
  wordTrie: Trie
  cards: SerializableSearchableCard<TCard>[]
}

export type Index<TCard extends Searchable = Searchable> = {
  exact: Map<string, TCard[]>
  initials: Map<string, TCard[]>
  words: Map<string, TCard[]>
  ngrams: Map<string, TCard[]>
  wordTree: BKTree
  wordTrie: Trie
  cards: TCard[]
}

type SerializableBKTree = {
  root: SerializableBKTreeNode | null
}

type SerializableBKTreeNode = {
  word: string
  maxChildDistance: number
  children: Record<number, SerializableBKTreeNode>
}

export function buildCardIndex<TCard extends Searchable>(
  cardsData: Iterable<TCard>,
): Index<TCard> {
  const exact = new Map<string, TCard[]>()
  const initials = new Map<string, TCard[]>()
  const words = new Map<string, TCard[]>()
  const ngrams = new Map<string, TCard[]>()
  const allWords = new Set<string>()
  const cards: TCard[] = []

  for (const card of cardsData) {
    const exactList = exact.get(card.norm) ?? []
    exactList.push(card)
    exact.set(card.norm, exactList)

    const initialsList = initials.get(card.initials) ?? []
    initialsList.push(card)
    initials.set(card.initials, initialsList)

    for (const word of card.words) {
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

    cards.push(card)
  }

  return {
    exact,
    initials,
    words,
    ngrams,
    wordTree: buildBKTree(allWords),
    wordTrie: buildTrie(allWords),
    cards,
  }
}

export function indexToFile<TCard extends Searchable>(index: Index<TCard>): IndexFile<TCard> {
  const { exact, initials, words, ngrams, cards } = index

  const cardsSerializable = cards.map(serializeCardInfo)

  const cardIndex = new Map<TCard, number>()
  cards.forEach((card, idx) => cardIndex.set(card, idx))

  function getIndexOrThrow(card: TCard): number {
    const idx = cardIndex.get(card)
    if (idx === undefined) {
      throw new Error(`Card not found in index cache: ${card.name}`)
    }
    return idx
  }

  const exactObj: Record<string, number[]> = {}
  for (const [norm, cardList] of exact.entries()) {
    exactObj[norm] = cardList.map(getIndexOrThrow)
  }

  const initialsObj: Record<string, number[]> = {}
  for (const [key, cardList] of initials.entries()) {
    initialsObj[key] = cardList.map(getIndexOrThrow)
  }

  const wordsObj: Record<string, number[]> = {}
  for (const [word, cardList] of words.entries()) {
    wordsObj[word] = cardList.map(getIndexOrThrow)
  }

  const ngramsObj: Record<string, number[]> = {}
  for (const [ngram, cardList] of ngrams.entries()) {
    ngramsObj[ngram] = cardList.map(getIndexOrThrow)
  }

  return {
    version: 2,
    fetchedAt: new Date().toISOString(),
    exact: exactObj,
    initials: initialsObj,
    words: wordsObj,
    ngrams: ngramsObj,
    wordTree: serializeBKTree(index.wordTree),
    wordTrie: index.wordTrie,
    cards: cardsSerializable,
  }
}

export function indexFileToIndex<TCard extends Searchable>(
  indexCache: IndexFile<TCard>,
): Index<TCard> {
  const cards = indexCache.cards.map(deserializeCardInfo)

  const exact = new Map<string, TCard[]>()
  for (const [key, indexes] of Object.entries(indexCache.exact)) {
    exact.set(key, indexes.map((idx) => cards[idx]))
  }
  const initials = new Map<string, TCard[]>()
  if (typeof indexCache.initials === "object" && indexCache.initials !== null) {
    for (const [key, indexes] of Object.entries(indexCache.initials)) {
      initials.set(key, indexes.map((idx) => cards[idx]))
    }
  }
  const words = new Map<string, TCard[]>()
  for (const [word, indexes] of Object.entries(indexCache.words)) {
    words.set(word, indexes.map((idx) => cards[idx]))
  }
  const ngrams = new Map<string, TCard[]>()
  if (typeof indexCache.ngrams === "object" && indexCache.ngrams !== null) {
    for (const [ngram, indexes] of Object.entries(indexCache.ngrams)) {
      ngrams.set(ngram, indexes.map((idx) => cards[idx]))
    }
  }
  const wordTree = deserializeBKTree(indexCache.wordTree)
  const wordTrie = indexCache.wordTrie

  return { exact, initials, words, ngrams, wordTree, wordTrie, cards }
}

export function serializeBKTree(tree: BKTree): SerializableBKTree {
  if (!tree.root) {
    return { root: null }
  }

  function serializeNode(node: BKTreeNode): SerializableBKTreeNode {
    const children: Record<number, SerializableBKTreeNode> = {}
    for (const [distance, child] of node.children.entries()) {
      children[distance] = serializeNode(child)
    }
    return { word: node.word, maxChildDistance: node.maxChildDistance, children }
  }

  return { root: serializeNode(tree.root) }
}

export function deserializeBKTree(tree: SerializableBKTree): BKTree {
  function deserializeNode(nodeRecord: SerializableBKTreeNode): BKTreeNode {
    const children = new Map<number, BKTreeNode>()

    for (const [distanceKey, childRecord] of Object.entries(nodeRecord.children)) {
      const distance = Number(distanceKey)
      children.set(distance, deserializeNode(childRecord))
    }
    return { word: nodeRecord.word, children, maxChildDistance: nodeRecord.maxChildDistance }
  }

  return { root: tree.root === null ? null : deserializeNode(tree.root) }
}

export function serializeCardInfo<TCard extends Searchable>(
  card: TCard,
): SerializableSearchableCard<TCard> {
  return {
    ...card,
    words: Array.from(card.words),
  }
}

export function deserializeCardInfo<TCard extends Searchable>(
  card: SerializableSearchableCard<TCard>,
): TCard {
  return {
    ...card,
    words: new Set(card.words),
    wordSpans: card.wordSpans,
  } as TCard
}
