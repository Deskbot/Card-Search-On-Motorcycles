// do not rename this file to index.ts

import { BKTree, BKTreeNode, buildBKTree } from "./bkTree.ts"
import { generateNgrams } from "./ngrams.ts"
import { NGRAM_SIZE } from "./search-config.ts"
import { buildTrie, Trie } from "./trie.ts"
import { Searchable } from "./types.ts"

export type IndexFile = {
  ids: Record<number, number>
  exact: Record<string, number[]>
  initials: Record<string, number[]>
  words: Record<string, number[]>
  ngrams: Record<string, number[]>
  wordTree: SerializableBKTree
  wordTrie: Trie
  cards: Searchable[]
}

export type Index = {
  ids: Map<number, Searchable>
  exact: Map<string, Searchable[]>
  initials: Map<string, Searchable[]>
  words: Map<string, Searchable[]>
  ngrams: Map<string, Searchable[]>
  wordTree: BKTree
  wordTrie: Trie
  cards: Searchable[]
}

type SerializableBKTree = {
  root: SerializableBKTreeNode | null
}

type SerializableBKTreeNode = {
  word: string
  maxChildDistance: number
  children: Record<number, SerializableBKTreeNode>
}

export function buildCardIndex(cardsData: Iterable<Searchable>): Index {
  const ids  = new Map<number, Searchable>()
  const exact = new Map<string, Searchable[]>()
  const initials = new Map<string, Searchable[]>()
  const words = new Map<string, Searchable[]>()
  const ngrams = new Map<string, Searchable[]>()
  const allWords = new Set<string>()
  const cards: Searchable[] = []

  for (const card of cardsData) {
    ids.set(card.id, card)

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

    cards.push(card)
  }

  return {
    ids,
    exact,
    initials,
    words,
    ngrams,
    wordTree: buildBKTree(allWords),
    wordTrie: buildTrie(allWords),
    cards,
  }
}

export function indexToFile(index: Index): IndexFile {
  const { ids, exact, initials, words, ngrams, cards } = index

  const cardIndex = new Map<Searchable, number>()
  cards.forEach((card, idx) => cardIndex.set(card, idx))

  function getIndexOrThrow(card: Searchable): number {
    const idx = cardIndex.get(card)
    if (idx === undefined) {
      throw new Error(`Card not found in index cache: ${card.name}`)
    }
    return idx
  }

  const idsObj: Record<string, number> = {}
  for (const [id, card] of ids.entries()) {
    idsObj[id] = getIndexOrThrow(card)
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
    ids: idsObj,
    exact: exactObj,
    initials: initialsObj,
    words: wordsObj,
    ngrams: ngramsObj,
    wordTree: serializeBKTree(index.wordTree),
    wordTrie: index.wordTrie,
    cards,
  }
}

export function indexFileToIndex(
  indexCache: IndexFile,
): Index {
  const cards = indexCache.cards

  function fromIndex(idx: number): Searchable {
    const card = cards[idx]
    if (!card) {
      throw new Error(`Card index ${idx} is out of bounds`)
    }
    return card
  }

  const ids = new Map<number, Searchable>()
  for (const [idStr, idx] of Object.entries(indexCache.ids)) {
    ids.set(Number(idStr), fromIndex(idx))
  }

  const exact = new Map<string, Searchable[]>()
  for (const [key, indexes] of Object.entries(indexCache.exact)) {
    exact.set(key, indexes.map(idx => fromIndex(idx)))
  }
  const initials = new Map<string, Searchable[]>()
  if (typeof indexCache.initials === "object" && indexCache.initials !== null) {
    for (const [key, indexes] of Object.entries(indexCache.initials)) {
      initials.set(key, indexes.map(idx => fromIndex(idx)))
    }
  }
  const words = new Map<string, Searchable[]>()
  for (const [word, indexes] of Object.entries(indexCache.words)) {
    words.set(word, indexes.map(idx => fromIndex(idx)))
  }
  const ngrams = new Map<string, Searchable[]>()
  if (typeof indexCache.ngrams === "object" && indexCache.ngrams !== null) {
    for (const [ngram, indexes] of Object.entries(indexCache.ngrams)) {
      ngrams.set(ngram, indexes.map(idx => fromIndex(idx)))
    }
  }
  const wordTree = deserializeBKTree(indexCache.wordTree)
  const wordTrie = indexCache.wordTrie

  return { ids, exact, initials, words, ngrams, wordTree, wordTrie, cards }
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
