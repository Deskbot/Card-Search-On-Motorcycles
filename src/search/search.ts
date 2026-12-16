import { knownAbbreviations } from "./abbreviations.ts"
import { searchBKTree } from "./bkTree.ts"
import { Index } from "./indexing.ts"
import { generateNgrams } from "./ngrams.ts"
import { MAX_BK_DISTANCE, MIN_INITIALS_LENGTH, NGRAM_SIZE, RESULTS_LIMIT } from "./search-config.ts"
import { normalise, tokeniseOrdered, WordSpan } from "./text.ts"
import { searchTrie } from "./trie.ts"
import { Searchable } from "./types.ts"

export type SearchDebugInfo = {
  query: string
  exactTime: number
  abbrevTime: number
  initialsTime: number
  overlapsTime: number
  trieTime: number
  bkTreeTime: number
  orderTime: number
  fuzzySortTime: number
  qtyToFuzzySort?: number
  ngramTime: number
  totalTime: number
}

function initSearchDebugInfo(query: string): SearchDebugInfo {
  return {
    query,
    exactTime: 0,
    abbrevTime: 0,
    initialsTime: 0,
    overlapsTime: 0,
    trieTime: 0,
    bkTreeTime: 0,
    orderTime: 0,
    fuzzySortTime: 0,
    ngramTime: 0,
    totalTime: 0,
    qtyToFuzzySort: 0,
  }
}

export function debugInfoToString(info: SearchDebugInfo): string {
  const table = {
    exact: info.exactTime.toFixed(2) + "ms",
    abbrevTime: info.abbrevTime.toFixed(2) + "ms",
    initials: info.initialsTime.toFixed(2) + "ms",
    overlaps: info.overlapsTime.toFixed(2) + "ms",
    trie: info.trieTime.toFixed(2) + "ms",
    bkTree: info.bkTreeTime.toFixed(2) + "ms",
    orderTime: info.orderTime.toFixed(2) + "ms",
    fuzzySort: info.fuzzySortTime.toFixed(2) + "ms",
    ngrams: info.ngramTime.toFixed(2) + "ms",
    total: info.totalTime.toFixed(2) + "ms",
    qtyToFuzzySort: info.qtyToFuzzySort?.toString() ?? "",
  }

  const col1Width = Math.max(...Object.keys(table).map((text) => text.length))
  const col2Width = Math.max(...Object.values(table).map((text) => text.length))

  const rows: string[] = []
  for (const [key, value] of Object.entries(table)) {
    rows.push(`${key.padEnd(col1Width)} ${value.padStart(col2Width)}`)
  }
  return rows.join("\n")
}

/**
 * Finds cards that match the given query string, using the provided index.
 * @param query String to search for in card names
 * @param index Index containing cards that can be searched in an efficient manner
 * @param filter Optional filter function to further restrict the results.
 *               This will affect performance, so use with caution. Consider using a memoised function.
 *               It is better to create an index that does not contain unwanted cards.
 *               This feature is provided for scenarios where the set of wanted cards changes on the fly,
 *               and a building a new index is not practical.
 * @returns A list of cards that match the query, sorted by closest match first.
 */
export function findMatches(
  query: string,
  index: Index,
  filter?: (card: Searchable) => boolean,
): Searchable[] {
  return findMatchesWithDebug(query, index, filter).results
}

/**
 * @see {findMatches} but also returns debug information about the search process.
 */
export function findMatchesWithDebug(
  query: string,
  index: Index,
  filter?: (card: Searchable) => boolean,
): { results: Searchable[]; debug: SearchDebugInfo }
{
  const { cards, exact, initials, ngrams } = index
  const debug = initSearchDebugInfo(query)

  const queryNorm = normalise(query)
  const isWanted = filter ?? (() => true)

  // Maintain ordered results in an array. A separate Set is only used for fast duplicate detection,
  // not as the data structure that determines result order.
  const results: Searchable[] = []
  const resultSet = new Set<number>()
  // Every stage adds its results through here, so that none of them can bypass the filter.
  const append = (card: Searchable) => {
    const key = card.id
    if (resultSet.has(key) || results.length >= RESULTS_LIMIT || !isWanted(card)) {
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

  // 2. Known abbreviations
  const abbrevStart = performance.now()
  const idForAbbrev = knownAbbreviations[queryNorm]
  if (idForAbbrev !== undefined) {
    const card = cards.get(idForAbbrev)
    if (card !== undefined) {
      append(card)
    } else {
      console.warn(`Abbreviation ${queryNorm} is mapped to an unknown id ${idForAbbrev}.`)
    }
  }
  debug.abbrevTime = performance.now() - abbrevStart

  // 3. Initials should match card initials directly.
  const initialsStart = performance.now()
  if (queryNorm.length >= MIN_INITIALS_LENGTH) {
    const initialMatches = initials.get(queryNorm) ?? []
    for (const card of initialMatches) {
      append(card)
    }
  }
  debug.initialsTime = performance.now() - initialsStart

  // 4. Fuzzy matching.
  if (resultSet.size < RESULTS_LIMIT) {
    fuzzyMatching(query, index, resultSet, append, isWanted, debug)
  }

  // 5. N-gram matches for partial substring matches.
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

function fuzzyMatching(
  query: string,
  index: Index,
  resultSet: Set<number>,
  append: (card: Searchable) => void,
  isWanted: (card: Searchable) => boolean,
  debug: SearchDebugInfo,
) {
  const { words, wordTree, wordTrie } = index
  const queryWords = tokeniseOrdered(query)

  const resultsNeeded = RESULTS_LIMIT - resultSet.size
  let potentialCards = 0

  const fuzzyResults = new Map<number, FuzzyCardScores<Searchable>>()

  function getOrCreateFuzzyScores(card: Searchable): FuzzyCardScores<Searchable> {
    const key = card.id
    let scores = fuzzyResults.get(key)
    if (scores === undefined) {
      scores = createFuzzyCardScores(card, queryWords.length)
      fuzzyResults.set(key, scores)
    }
    return scores
  }

  /**
   * Whether the filter rejects a card. Candidates are checked as they are found, rather than only when they become
   * results, because collecting stops once there are enough: unwanted cards would take the place of wanted ones.
   * Existing candidates have already been checked, which saves calling a filter that may be slow.
   */
  function isRejected(card: Searchable): boolean {
    return !fuzzyResults.has(card.id) && !isWanted(card)
  }

  /**
   * This was added to prevent a card with several similar words from being counted better.
   * This query word will only contribute to the score of a card once, starting with the higher criteria.
   * In the case of hyphens where we have the same words in the card words effectively multiple times, i.e. super & supernimble
   * We can't count an exact match twice.
   * Prefix matches will have the same score i.e. an input of "super" has a score of 5.
   * The input will likely only match one of them closely with levenshtein, so we likely won't count both matches.
   */
  const queryWordToCardsMatched: Set<number>[] = Array.from(
    { length: queryWords.length },
    () => new Set(),
  )

  // 3.1 Cards with exact overlapping words. Use the cached word map to reduce candidates.
  const overlapsStart = performance.now()
  for (let queryWordIndex = 0; queryWordIndex < queryWords.length; queryWordIndex++) {
    const queryWord = queryWords[queryWordIndex]
    const cardsFromQueryWord = queryWordToCardsMatched[queryWordIndex]

    const cardsWithQueryWord = words.get(queryWord) ?? []

    for (const card of cardsWithQueryWord) {
      if (resultSet.has(card.id)) {
        continue
      }
      if (cardsFromQueryWord.has(card.id)) {
        continue
      }
      cardsFromQueryWord.add(card.id)

      if (isRejected(card)) {
        continue
      }

      potentialCards += 1

      const scores = getOrCreateFuzzyScores(card)
      recordWordMatch(scores, queryWordIndex, queryWord)
      scores.overlapTotal += 1
    }
  }
  debug.overlapsTime += performance.now() - overlapsStart

  /**
   * If we have found enough potential cards, we don't need to add more.
   * (That would just increase the amount of cards we need to sort.)
   * We just want scoring info for sorting the cards we already have.
   */
  let noNewCards = potentialCards >= resultsNeeded

  // 3.2 Prefix matches from the cached trie.
  const trieStart = performance.now()
  for (let queryWordIndex = 0; queryWordIndex < queryWords.length; queryWordIndex++) {
    const queryWord = queryWords[queryWordIndex]
    const cardsFromQueryWord = queryWordToCardsMatched[queryWordIndex]

    const prefixWords = searchTrie(wordTrie, queryWord)
    for (const word of prefixWords) {
      const cards = words.get(word) ?? []
      for (const card of cards) {
        if (resultSet.has(card.id)) {
          continue
        }
        if (cardsFromQueryWord.has(card.id)) {
          continue
        }
        cardsFromQueryWord.add(card.id)

        if (noNewCards && !fuzzyResults.has(card.id)) {
          continue
        }
        if (isRejected(card)) {
          continue
        }

        potentialCards += 1

        const scores = getOrCreateFuzzyScores(card)
        recordWordMatch(scores, queryWordIndex, word)
        scores.prefixQuality += queryWord.length
      }
    }
  }
  debug.trieTime = performance.now() - trieStart

  noNewCards = potentialCards >= resultsNeeded

  // 3.3 Fuzzy matches from the BK-tree for words that are similar to the query words.
  const bkTreeStart = performance.now()
  for (let queryWordIndex = 0; queryWordIndex < queryWords.length; queryWordIndex++) {
    const queryWord = queryWords[queryWordIndex]
    const cardsFromQueryWord = queryWordToCardsMatched[queryWordIndex]

    const maxDistance = Math.min(MAX_BK_DISTANCE, Math.ceil(queryWord.length / 2))
    const bkResults = searchBKTree(wordTree, queryWord, maxDistance)
    for (const { word, distance } of bkResults) {
      const cards = words.get(word) ?? []
      for (const card of cards) {
        if (resultSet.has(card.id)) {
          continue
        }
        if (cardsFromQueryWord.has(card.id)) {
          continue
        }
        cardsFromQueryWord.add(card.id)

        if (noNewCards && !fuzzyResults.has(card.id)) {
          continue
        }
        if (isRejected(card)) {
          continue
        }

        potentialCards += 1

        const scores = getOrCreateFuzzyScores(card)
        recordWordMatch(scores, queryWordIndex, word)
        scores.bkQuality += bkQuality(queryWord, word, distance)
      }
    }
  }
  debug.bkTreeTime = performance.now() - bkTreeStart

  // Sort fuzzy results, and add the best ones to the results.
  const fuzzySortStart = performance.now()
  const sortedFuzzyResults = fuzzySort([...fuzzyResults.values()], queryWords, debug)
  debug.fuzzySortTime = performance.now() - fuzzySortStart
  debug.qtyToFuzzySort = fuzzyResults.size

  // append the number of cards needed from the sorted list
  for (let i = 0; i < sortedFuzzyResults.length; i++) {
    append(sortedFuzzyResults[i].card)
  }
}

function bkQuality(queryWord: string, foundWord: string, distance: number) {
  return 1 - distance / Math.max(queryWord.length, foundWord.length)
}

/**
 * @param cardScores Scores for a card
 * @param queryWordIndex The position of the query word in the input
 * @param queryWordInterpreted The word we think the query word could be in this card name.
 */
function recordWordMatch(
  cardScores: FuzzyCardScores<Searchable>,
  queryWordIndex: number,
  queryWordInterpreted: string,
) {
  const spans = cardScores.card.wordSpans[queryWordInterpreted]
  if (spans === undefined) {
    return
  }

  // Get reference to candidates so we can add more
  const candidates = cardScores.inputToPossibleSpans[queryWordIndex]

  // Find spans for the given word. Could be more than one if the word appears twice in the card name.
  candidates.push(...spans)
}

/**
 * Compute how many query words can be matched in left-to-right order.
 *
 * We greedily choose the earliest card-word position for each query word that
 * still comes after the previous chosen position. The result is a score that
 * prefers cards where the candidate matches preserve the input word order.
 */
function orderedMatchScore(orderedMatchCandidates: WordSpan[][], debug: SearchDebugInfo): number {
  const orderStart = performance.now()

  let previousEnd = 0
  let score = 0

  for (const candidates of orderedMatchCandidates) {
    let bestMatch: WordSpan | undefined
    for (const candidate of candidates) {
      if (
        candidate.start >= previousEnd
        && (bestMatch === undefined || candidate.start < bestMatch.start)
      ) {
        bestMatch = candidate
      }
    }
    if (bestMatch === undefined) {
      continue
    }
    score += 1
    previousEnd = bestMatch.end
  }

  debug.orderTime += performance.now() - orderStart

  return score
}

function buildNgramCandidates(
  query: string,
  ngrams: Map<string, Searchable[]>,
  resultSet: Set<number>,
): { card: Searchable; score: number }[] {
  if (query.length < NGRAM_SIZE) {
    return []
  }

  const queryNgrams = generateNgrams(query, NGRAM_SIZE)
  const cardScores = new Map<Searchable, { card: Searchable; score: number }>()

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

type FuzzyCardScores<S extends Searchable> = {
  card: S
  overlapTotal: number
  orderedQuality?: number
  prefixQuality: number
  bkQuality: number

  /**
   * Record of index of input word to a list of possible spans that it matches.
   */
  inputToPossibleSpans: WordSpan[][]
}

function createFuzzyCardScores(
  card: Searchable,
  queryWordCount: number,
): FuzzyCardScores<Searchable> {
  return {
    card,
    overlapTotal: 0,
    orderedQuality: undefined,
    prefixQuality: 0,
    bkQuality: 0,
    inputToPossibleSpans: Array.from({ length: queryWordCount }, () => []),
  }
}

function fuzzySort(
  items: FuzzyCardScores<Searchable>[],
  queryWords: string[],
  debug: SearchDebugInfo,
): FuzzyCardScores<Searchable>[] {

  items.sort((a, b) => {
    // Prefer cards with more overlapping words.
    if (a.overlapTotal !== b.overlapTotal) {
      return b.overlapTotal - a.overlapTotal
    }

    // If they have the same word overlaps, prefer cards with better prefix matches.
    if (a.prefixQuality !== b.prefixQuality) {
      return b.prefixQuality - a.prefixQuality
    }

    // If they have the same prefix matches, prefer cards with better BK-tree matches.
    if (a.bkQuality !== b.bkQuality) {
      return b.bkQuality - a.bkQuality
    }

    // Prefer cards whose words match the query from left to right.
    if (a.orderedQuality === undefined) {
      a.orderedQuality = orderedMatchScore(a.inputToPossibleSpans, debug)
    }
    if (b.orderedQuality === undefined) {
      b.orderedQuality = orderedMatchScore(b.inputToPossibleSpans, debug)
    }
    if (a.orderedQuality !== b.orderedQuality) {
      return b.orderedQuality - a.orderedQuality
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

  return items
}
