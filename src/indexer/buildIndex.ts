import { buildBKTree } from "../search/bkTree.ts"
import { Index } from "../search/indexing.ts"
import { NGRAM_SIZE } from "../search/search-config.ts"
import { Searchable } from "../search/searchable.ts"
import { generateNgrams } from "../search/text.ts"
import { buildTrie } from "../search/trie.ts"
import { mergeWordSpans } from "../search/word-spans.ts"
import { buildKnownWords, compoundWordSpans } from "./compoundWords.ts"

/**
 * Builds the search index for the given cards.
 * Backend only: splitting compound words loads an English word list from disk.
 * Browsers should load a prebuilt index with deserializeIndex instead.
 * @param archetypes Archetype names (e.g. "Watt"). Their words help split compound card words such as "Wattuna".
 */
export function buildCardIndex(cardsData: Iterable<Searchable>, archetypes: Iterable<string> = []): Index {
  const exact = new Map<string, Searchable[]>()
  const initials = new Map<string, Searchable[]>()
  const words = new Map<string, Searchable[]>()
  const ngrams = new Map<string, Searchable[]>()
  const allWords = new Set<string>()
  const cards: Map<number, Searchable> = new Map()

  // Compound words can only be split once we know the vocabulary of every card name.
  // The index holds copies of the cards with the split words added, so the caller's cards are left unchanged.
  const givenCards = [...cardsData]
  const knownWords = buildKnownWords(givenCards, archetypes)
  const cardList = givenCards.map((card) => ({
    ...card,
    wordSpans: mergeWordSpans(card.wordSpans, compoundWordSpans(card, knownWords)),
  }))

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
