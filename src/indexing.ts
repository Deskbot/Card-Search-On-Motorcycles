// do not rename this file to index.ts

import { BKTree, BKTreeNode, buildBKTree } from "./bkTree.ts"
import { loadCardData, readIndexCache, writeIndexCache } from "./cache.ts"
import { CardInfo } from "./data.ts"
import { generateNgrams } from "./ngrams.ts"
import { NGRAM_SIZE } from "./search-config.ts"
import { Trie, buildTrie } from "./trie.ts"

let cachedCardIndex: Index | null = null

export type IndexFile = {
  fetchedAt: string
  exact: Record<string, number[]>
  initials: Record<string, number[]>
  words: Record<string, number[]>
  ngrams: Record<string, number[]>
  wordTree: SerializableBKTree
  wordTrie: Trie
  cards: SerializableCardInfo[]
}

export type Index = {
  exact: Map<string, CardInfo[]>;
  initials: Map<string, CardInfo[]>;
  words: Map<string, CardInfo[]>;
  ngrams: Map<string, CardInfo[]>;
  wordTree: BKTree;
  wordTrie: Trie;
  cards: CardInfo[]
}

type SerializableBKTree = {
  root: SerializableBKTreeNode | null
}

type SerializableBKTreeNode = {
  word: string
  children: Record<number, SerializableBKTreeNode>
}

export type SerializableCardInfo = Omit<CardInfo, "words"> & {
  words: string[]
}

export function buildCardIndex(cardsData: SerializableCardInfo[]): Index {
  const exact = new Map<string, CardInfo[]>()
  const initials = new Map<string, CardInfo[]>()
  const words = new Map<string, CardInfo[]>()
  const ngrams = new Map<string, CardInfo[]>()
  const allWords = new Set<string>()
  const cards: CardInfo[] = []

  for (const cardSerialisable of cardsData) {
    const card = deserializeCardInfo(cardSerialisable)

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

    // Generate character n-grams from normalized name
    const nameNgrams = generateNgrams(card.norm, NGRAM_SIZE)
    for (const ngram of nameNgrams) {
      const ngramList = ngrams.get(ngram) ?? []
      ngramList.push(card)
      ngrams.set(ngram, ngramList)
    }

    cards.push(card)
  }

  const wordTree = buildBKTree(allWords)

  return {
    exact,
    initials,
    words,
    ngrams,
    wordTree,
    wordTrie: buildTrie(allWords),
    cards,
  }
}

export function indexToFile(index: Index): IndexFile {
  const { exact, initials, words, ngrams, cards } = index

  const cardsSerializable = cards.map(serializeCardInfo)

  const cardIndex = new Map<CardInfo, number>()
  cards.forEach((card, idx) => cardIndex.set(card, idx))

  function getIndexOrThrow(card: CardInfo): number {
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

export async function loadCardIndex(): Promise<Index> {
  if (cachedCardIndex) {
    return cachedCardIndex
  }

  const indexCache = await readIndexCache()
  if (indexCache) {
    cachedCardIndex = indexFileToIndex(indexCache)
    return cachedCardIndex
  }

  const cards = await loadCardData()
  const index = buildCardIndex(cards)
  await writeIndexCache(indexToFile(index))
  cachedCardIndex = index
  return cachedCardIndex
}

export function indexFileToIndex(indexCache: IndexFile): Index {
  const cards = indexCache.cards.map((card) => ({
    ...card,
    words: new Set(card.words)
  }))

  const exact = new Map<string, CardInfo[]>()
  for (const [key, indexes] of Object.entries(indexCache.exact)) {
    exact.set(key, indexes.map((idx) => cards[idx]))
  }
  const initials = new Map<string, CardInfo[]>()
  if (typeof indexCache.initials === "object" && indexCache.initials !== null) {
    for (const [key, indexes] of Object.entries(indexCache.initials)) {
      initials.set(key, indexes.map((idx) => cards[idx]))
    }
  }
  const words = new Map<string, CardInfo[]>()
  for (const [word, indexes] of Object.entries(indexCache.words)) {
    words.set(word, indexes.map((idx) => cards[idx]))
  }
  const ngrams = new Map<string, CardInfo[]>()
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
    return { word: node.word, children }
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
    return { word: nodeRecord.word, children }
  }

  return { root: tree.root === null ? null : deserializeNode(tree.root) }
}

export function serializeCardInfo(card: CardInfo): SerializableCardInfo {
  return {
    ...card,
    words: Array.from(card.words)
  }
}

export function deserializeCardInfo(card: SerializableCardInfo): CardInfo {
  return {
    ...card,
    words: new Set(card.words)
  }
}
