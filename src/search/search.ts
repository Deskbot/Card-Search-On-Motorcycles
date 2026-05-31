import { SearchableCard } from "../data/types.ts"
import { searchBKTree } from "./bkTree.ts"
import { Index } from "./indexing.ts"
import { knownInitials } from "./initials.ts"
import { generateNgrams } from "./ngrams.ts"
import { MAX_BK_DISTANCE, MIN_INITIALS_LENGTH, NGRAM_SIZE, RESULTS_LIMIT } from "./search-config.ts"
import { boundedLevenshtein, normalise, tokenise } from "./text.ts"
import { searchTrie } from "./trie.ts"

export type SearchDebugInfo = {
  query: string
  exactTime: number
  initialsTime: number
  overlapsTime: number
  trieTime: number
  bkTreeTime: number
  fuzzySortTime: number
  ngramTime: number
  totalTime: number
}

export function debugInfoToString(info: SearchDebugInfo): string {
  const table = {
    exact: info.exactTime.toFixed(2) + "ms",
    initials: info.initialsTime.toFixed(2) + "ms",
    overlaps: info.overlapsTime.toFixed(2) + "ms",
    trie: info.trieTime.toFixed(2) + "ms",
    bkTree: info.bkTreeTime.toFixed(2) + "ms",
    fuzzySort: info.fuzzySortTime.toFixed(2) + "ms",
    ngrams: info.ngramTime.toFixed(2) + "ms",
    total: info.totalTime.toFixed(2) + "ms",
  }

  const col1Width = Math.max(...Object.keys(table).map((text) => text.length))
  const col2Width = Math.max(...Object.values(table).map((text) => text.length))

  const rows: string[] = []
  for (const [key, value] of Object.entries(table)) {
    rows.push(`${key.padEnd(col1Width)} ${value.padStart(col2Width)}`)
  }
  return rows.join("\n")
}

export function findMatches<TCard extends SearchableCard>(
  query: string,
  index: Index<TCard>,
): { results: TCard[]; debug: SearchDebugInfo } {
  const { exact, initials, words, ngrams, wordTree, wordTrie } = index
  const debug: SearchDebugInfo = {
    query,
    exactTime: 0,
    initialsTime: 0,
    overlapsTime: 0,
    trieTime: 0,
    bkTreeTime: 0,
    fuzzySortTime: 0,
    ngramTime: 0,
    totalTime: 0,
  }

  const queryNorm = normalise(query)
  const queryWords = tokenise(query)

  // Maintain ordered results in an array. A separate Set is only used for fast duplicate detection,
  // not as the data structure that determines result order.
  const results: TCard[] = []
  const resultSet = new Set<number>()
  const append = (card: TCard) => {
    const key = card.id
    if (resultSet.has(key) || results.length >= RESULTS_LIMIT) {
      return
    }
    resultSet.add(key)
    results.push(card)
  }

  const startTime = performance.now()

  // 1. Exact normalized match gets highest priority.
  const exactStart = performance.now()
  const exactMatches = exact.get(queryNorm) ?? []
  for (const card of exactMatches) {
    append(card)
  }
  debug.exactTime = performance.now() - exactStart

  // 2. Exact shorthand input (e.g. initials) should match card initials directly.
  const initialsStart = performance.now()
  const knownBestInitialsMatch = knownInitials[queryNorm]
  if (knownBestInitialsMatch !== undefined) {
    for (const card of exact.get(knownBestInitialsMatch()) ?? []) {
      append(card)
    }
  }
  if (queryNorm.length >= MIN_INITIALS_LENGTH) {
    const initialMatches = initials.get(queryNorm) ?? []
    for (const card of initialMatches) {
      append(card)
    }
  }
  debug.initialsTime = performance.now() - initialsStart

  // 3. Fuzzy matching.

  let overlapsStart: number
  let trieStart: number
  let bkTreeStart: number
  let fuzzySortStart: number

  if (results.length < RESULTS_LIMIT) {
    const resultsNeeded = RESULTS_LIMIT - results.length
    const fuzzyResults = new Map<number, FuzzyCardScores<TCard>>()

    function initFuzzyResults(card: TCard) {
      const key = card.id
      if (!fuzzyResults.has(key)) {
        fuzzyResults.set(key, {
          card,
          overlapTotal: 0,
          orderedQuality: 0,
          prefixQuality: 0,
          bkQuality: 0,
        })
      }
    }

    for (const queryWord of queryWords) {
      /**
       * This was added to prevent a card with several similar words from being counted better.
       * This query word will only contribute to the score of a card once, starting with the higher criteria.
       * In the case of hyphens where we have the same words in the card words effectively multiple times, i.e. super & supernimble
       * We can't count an exact match twice.
       * Prefix matches will have the same score i.e. an input of "super" has a score of 5.
       * The input will likely only match one of them closely with levenshtein, so we likely won't count both matches.
       */
      const cardsAlreadyMatched = new Set<number>()
      const queryWordLength = queryWord.length

      // 3.1 Cards with exact overlapping words. Use the cached word map to reduce candidates.
      overlapsStart = performance.now()
      const cardsWithQueryWord = words.get(queryWord) ?? []

      for (const card of cardsWithQueryWord) {
        if (resultSet.has(card.id)) {
          continue
        }
        initFuzzyResults(card)
        const scores = fuzzyResults.get(card.id)!
        scores.overlapTotal += 1
      }
      debug.overlapsTime += performance.now() - overlapsStart

      // 3.2 Prefix matches from the cached trie.
      trieStart = performance.now()
      const prefixWords = searchTrie(wordTrie, queryWord)
      for (const word of prefixWords) {
        const cards = words.get(word) ?? []
        for (const card of cards) {
          if (resultSet.has(card.id) || cardsAlreadyMatched.has(card.id)) {
            continue
          }
          cardsAlreadyMatched.add(card.id)

          initFuzzyResults(card)
          const scores = fuzzyResults.get(card.id)!
          scores.prefixQuality += queryWordLength
        }
      }
      debug.trieTime += performance.now() - trieStart

      // 3.3 Fuzzy matches from the BK-tree for words that are similar to the query words.
      bkTreeStart = performance.now()
      const maxDistance = Math.min(
        MAX_BK_DISTANCE,
        Math.floor(queryWordLength / 2),
      )
      const bkResults = searchBKTree(wordTree, queryWord, maxDistance)
      for (const { word, distance } of bkResults) {
        const cards = words.get(word) ?? []
        for (const card of cards) {
          if (resultSet.has(card.id) || cardsAlreadyMatched.has(card.id)) {
            continue
          }
          cardsAlreadyMatched.add(card.id)

          initFuzzyResults(card)
          const scores = fuzzyResults.get(card.id)!
          scores.bkQuality += bkQuality(queryWord, word, distance)
        }
      }
      debug.bkTreeTime += performance.now() - bkTreeStart
    }

    // Sort fuzzy results, and add the best ones to the results.
    fuzzySortStart = performance.now()
    const sortedFuzzyResults = fuzzySort([...fuzzyResults.values()], queryWords)
    debug.fuzzySortTime += performance.now() - fuzzySortStart

    const bestFuzzyMatches = sortedFuzzyResults.slice(0, resultsNeeded)
    for (const card of bestFuzzyMatches) {
      append(card)
    }
  }

  // 4. N-gram matches for partial substring matches.
  const ngramStart = performance.now()
  if (results.length < RESULTS_LIMIT) {
    const ngramCandidates = buildNgramCandidates(queryNorm, ngrams, resultSet)
    for (const { card } of ngramCandidates) {
      if (results.length >= RESULTS_LIMIT) {
        break
      }
      append(card)
    }
  }
  debug.ngramTime = performance.now() - ngramStart

  debug.totalTime = performance.now() - startTime

  return {
    results,
    debug,
  }
}

function bkQuality(queryWord: string, foundWord: string, distance: number) {
  return 1 - distance / Math.max(queryWord.length, foundWord.length)
}

function buildNgramCandidates<TCard extends SearchableCard>(
  query: string,
  ngrams: Map<string, TCard[]>,
  resultSet: Set<number>,
): { card: TCard; score: number }[] {
  if (query.length < NGRAM_SIZE) {
    return []
  }

  const queryNgrams = generateNgrams(query, NGRAM_SIZE)
  const cardScores = new Map<TCard, { card: TCard; score: number }>()

  for (const ngram of queryNgrams) {
    const cards = ngrams.get(ngram) ?? []
    for (const card of cards) {
      if (resultSet.has(card.id)) {
        continue
      }

      const entry = cardScores.get(card)
      if (entry === undefined) {
        cardScores.set(card, { card, score: 1 })
      } else {
        entry.score += 1
      }
    }
  }

  return [...cardScores.values()]
    .sort((entry1, entry2) =>
      entry2.score - entry1.score ||
      entry1.card.name.localeCompare(entry2.card.name)
    )
}

type FuzzyCardScores<TCard extends SearchableCard> = {
  card: TCard
  overlapTotal: number
  orderedQuality: number
  prefixQuality: number
  bkQuality: number
}

function fuzzySort<TCard extends SearchableCard>(
  items: FuzzyCardScores<TCard>[],
  queryWords: string[],
): TCard[] {
  for (const item of items) {
    item.orderedQuality = orderedMatchQuality(item.card, queryWords)
  }

  items.sort((a, b) => {
    // Prefer cards with more overlapping words.
    if (a.overlapTotal !== b.overlapTotal) {
      return b.overlapTotal - a.overlapTotal
    }

    // Prefer cards whose words match the query from left to right.
    if (a.orderedQuality !== b.orderedQuality) {
      return b.orderedQuality - a.orderedQuality
    }

    // If they have the same word overlaps, prefer cards with better prefix matches.
    if (a.prefixQuality !== b.prefixQuality) {
      return b.prefixQuality - a.prefixQuality
    }

    // If they have the same prefix matches, prefer cards with better BK-tree matches.
    if (a.bkQuality !== b.bkQuality) {
      return b.bkQuality - a.bkQuality
    }

    // Prefer names that are similar in length to the input.
    if (a.card.wordCount !== b.card.wordCount) {
      const queryLength = queryWords.length
      const aLengthDiff = Math.abs(a.card.wordCount - queryLength)
      const bLengthDiff = Math.abs(b.card.wordCount - queryLength)
      return aLengthDiff - bLengthDiff
    }

    // Otherwise sort alphabetically.
    return a.card.name.localeCompare(b.card.name)
  })

  return items.map((item) => item.card)
}

function orderedMatchQuality(
  card: SearchableCard,
  queryWords: string[],
): number {
  const nameWords = normalise(card.name.replace(/-/g, " "))
    .split(" ")
    .filter(Boolean)
  const allowSubsequence = queryWords.length > 1

  let nextStart = 0
  let score = 0

  for (const queryWord of queryWords) {
    const match = findNextOrderedWordMatch(
      nameWords,
      queryWord,
      nextStart,
      allowSubsequence,
    )
    if (match === undefined) {
      continue
    }

    score += 10 + match.quality
    nextStart = match.index + 1
  }

  return score
}

function findNextOrderedWordMatch(
  nameWords: string[],
  queryWord: string,
  start: number,
  allowSubsequence: boolean,
): { index: number; quality: number } | undefined {
  const maxDistance = Math.min(
    MAX_BK_DISTANCE,
    Math.floor(queryWord.length / 2),
  )

  for (let index = start; index < nameWords.length; index++) {
    const nameWord = nameWords[index]

    if (nameWord === queryWord) {
      return { index, quality: 4 }
    }

    if (nameWord.startsWith(queryWord)) {
      return { index, quality: 3 }
    }

    if (allowSubsequence && isSubsequence(queryWord, nameWord)) {
      return { index, quality: 2.5 }
    }

    const distance = boundedLevenshtein(queryWord, nameWord, maxDistance)
    if (distance <= maxDistance) {
      return {
        index,
        quality: 2 - distance / Math.max(queryWord.length, nameWord.length),
      }
    }
  }

  return undefined
}

function isSubsequence(needle: string, haystack: string): boolean {
  let needleIndex = 0

  for (const char of haystack) {
    if (char === needle[needleIndex]) {
      needleIndex += 1
      if (needleIndex === needle.length) {
        return true
      }
    }
  }

  return needle.length === 0
}
