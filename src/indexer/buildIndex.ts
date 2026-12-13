import { buildBKTree } from "../search/bkTree.ts"
import { Index } from "../search/indexing.ts"
import { NGRAM_SIZE } from "../search/search-config.ts"
import { CardName, newSearchable, Searchable } from "../search/searchable.ts"
import { generateNgrams } from "../search/text.ts"
import { buildTrie } from "../search/trie.ts"
import { addWordSpans } from "../search/word-spans.ts"
import { MultiMap } from "../util/multi-map.ts"
import { buildKnownWords, compoundWordSpans } from "./compoundWords.ts"

/**
 * Builds the search index for the given cards.
 * Backend only: splitting compound words loads an English word list from disk.
 * Browsers should load a prebuilt index with deserializeIndex instead.
 * @param additionalWords Words or names of the card game that the English dictionary lacks, e.g. "Watt".
 * They help split compound card words such as "Wattuna".
 */
export function buildCardIndex(cardNames: Iterable<CardName>, additionalWords: Iterable<string> = []): Index {
  const exact = new MultiMap<string, Searchable>()
  const initials = new MultiMap<string, Searchable>()
  const words = new MultiMap<string, Searchable>()
  const ngrams = new MultiMap<string, Searchable>()
  const allWords = new Set<string>()
  const cards = new Map<number, Searchable>()

  // Compound words can only be split once we know the vocabulary of every card name, so make every card first.
  // They are made here, rather than taken from the caller, so that adding the split words changes no one else's objects.
  const searchables = Array.from(cardNames, ({ id, name }) => newSearchable(id, name))
  const knownWords = buildKnownWords(searchables, additionalWords)

  for (const card of searchables) {
    // Add the parts of compound words before the card's words are indexed, so that the parts are indexed too.
    addWordSpans(card.wordSpans, compoundWordSpans(card, knownWords))

    exact.append(card.norm, card)
    initials.append(card.initials, card)

    for (const word in card.wordSpans) {
      words.append(word, card)
      allWords.add(word)
    }

    // Generate character n-grams from normalized name.
    const nameNgrams = generateNgrams(card.norm, NGRAM_SIZE)
    for (const ngram of nameNgrams) {
      ngrams.append(ngram, card)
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
