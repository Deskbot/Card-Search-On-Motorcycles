import { DEFAULT_RESULTS_LIMIT, MAX_BK_DISTANCE, MAX_NEW_GROUP_CARDS, MIN_INITIALS_LENGTH, NGRAM_SIZE } from "../config.ts"
import { Index } from "../indexer/indexing.ts"
import { knownAbbreviations } from "./abbreviations.ts"
import { searchBKTree } from "./bkTree.ts"
import { Searchable } from "./searchable.ts"
import { generateNgrams, normalise, tokeniseOrdered } from "./text.ts"
import { searchTrie } from "./trie.ts"
import { spansOfWord, WordSpan } from "./word-spans.ts"

export type SearchDebugInfo = {
  query: string
  exactTime: number
  abbrevTime: number
  joinTime: number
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
    joinTime: 0,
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
    join: info.joinTime.toFixed(2) + "ms",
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
 * @param limit The most results to return. Larger limits find and sort more candidates, so take longer.
 * @returns A list of cards that match the query, sorted by closest match first.
 */
export function findMatches(
  query: string,
  index: Index,
  filter: (card: Searchable) => boolean = () => true,
  limit: number = DEFAULT_RESULTS_LIMIT,
): Searchable[] {
  return findMatchesWithDebug(query, index, filter, limit).results
}

/**
 * @see {findMatches} but also returns debug information about the search process.
 */
export function findMatchesWithDebug(
  query: string,
  index: Index,
  filter: (card: Searchable) => boolean = () => true,
  limit: number = DEFAULT_RESULTS_LIMIT,
): { results: Searchable[]; debug: SearchDebugInfo }
{
  if (!Number.isInteger(limit) || limit < 1) {
    throw new Error(`Expected the result limit to be a positive integer, but it was ${limit}.`)
  }

  const { cards, exact, initials, ngrams } = index
  const debug = initSearchDebugInfo(query)

  const queryNorm = normalise(query)

  // Maintain ordered results in an array. A separate Set is only used for fast duplicate detection,
  // not as the data structure that determines result order.
  const results: Searchable[] = []
  const resultSet = new Set<number>()
  const append = (card: Searchable) => {
    const key = card.id
    if (resultSet.has(key) || results.length >= limit || !filter(card)) {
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
  if (resultSet.size < limit) {
    fuzzyMatching(query, index, resultSet, append, filter, debug, limit)
  }

  // 5. N-gram matches for partial substring matches.
  const ngramStart = performance.now()
  if (results.length < limit) {
    const ngramCandidates = buildNgramCandidates(queryNorm, ngrams, resultSet)
    for (const { card } of ngramCandidates) {
      if (results.length >= limit) {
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
  filter: (card: Searchable) => boolean,
  debug: SearchDebugInfo,
  limit: number,
) {
  const { words, wordTree, wordTrie } = index
  const queryWords = tokeniseOrdered(query)

  const resultsNeeded = limit - resultSet.size

  /** Cards that only groups of joined query words found. @see MAX_NEW_GROUP_CARDS */
  let newGroupCards = 0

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

  /**
   * For each query word, the cards a group has already matched it for.
   * Kept apart from queryWordToCardsMatched because a group may match a card that single words already matched.
   */
  const queryWordToCardsMatchedByGroup: Set<number>[] = Array.from(
    { length: queryWords.length },
    () => new Set(),
  )

  /**
   * Claims the query positions of a group of joined query words for a card, so that a card is only scored by one group
   * for each query word. Returns false if the card is already a result, a group already claimed any of the positions,
   * the card's single-word matches for those positions already score at least as well as the group would,
   * the filter rejects the card, or the card isn't a candidate yet and groups have already added as many cards as they
   * may (MAX_NEW_GROUP_CARDS).
   *
   * The single-word stages often find a weaker reading of the same words first, e.g. "minefield" as a prefix of
   * "minefieldriller". When the group scores better, it replaces those single-word scores rather than adding to them,
   * so a card is never credited twice for the same query word. (A card such as Minefield Eruption, whose "minefield"
   * is split into "mine" + "field", must not gain from both the split words and the group "minefield".)
   */
  function claimGroup(card: Searchable, first: number, size: number, groupParts: ScoreParts): boolean {
    if (resultSet.has(card.id)) {
      return false
    }
    for (let position = first; position < first + size; position++) {
      if (queryWordToCardsMatchedByGroup[position].has(card.id)) {
        return false
      }
    }

    const isNewCard = !fuzzyResults.has(card.id)
    if (isNewCard && newGroupCards >= MAX_NEW_GROUP_CARDS) {
      return false
    }
    // Check this before counting new cards, so that unwanted ones don't use up the few that groups may add.
    if (!filter(card)) {
      return false
    }

    // Only take over from single-word matches that the group beats, and remove what they added.
    const scores = fuzzyResults.get(card.id)
    if (scores !== undefined) {
      const replaced = emptyScoreParts()
      for (let position = first; position < first + size; position++) {
        const parts = scores.singleWordParts[position]
        replaced.overlap += parts.overlap
        replaced.prefix += parts.prefix
        replaced.bk += parts.bk
      }
      if (compareScoreParts(groupParts, replaced) <= 0) {
        return false
      }
      addToTotals(scores, replaced, -1)
      for (let position = first; position < first + size; position++) {
        scores.singleWordParts[position] = emptyScoreParts()
        scores.inputToPossibleSpans[position] = []
      }
    }

    for (let position = first; position < first + size; position++) {
      queryWordToCardsMatchedByGroup[position].add(card.id)
    }
    if (isNewCard) {
      newGroupCards += 1
    }
    return true
  }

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

      // Check candidates as they are found, not only when they become results. Collecting stops once there are enough,
      // so unwanted cards would take the place of wanted ones.
      if (!filter(card)) {
        continue
      }

      const scores = getOrCreateFuzzyScores(card)
      recordWordMatch(scores, queryWordIndex, queryWord)
      addSingleWordScore(scores, queryWordIndex, { overlap: 1, prefix: 0, bk: 0 })
    }
  }
  debug.overlapsTime += performance.now() - overlapsStart

  /**
   * If we have found enough potential cards, we don't need to add more.
   * (That would just increase the amount of cards we need to sort.)
   * We just want scoring info for sorting the cards we already have.
   */
  let noNewCards = fuzzyResults.size >= resultsNeeded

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

        // Only mark the card as matched for this query word once it is scored. A card skipped here can still be
        // found by the group stage, e.g. Doomcaliber Knight skipped for "doom" once enough cards have "doom".
        if (noNewCards && !fuzzyResults.has(card.id)) {
          continue
        }
        if (!filter(card)) {
          continue
        }
        cardsFromQueryWord.add(card.id)

        const scores = getOrCreateFuzzyScores(card)
        recordWordMatch(scores, queryWordIndex, word)
        addSingleWordScore(scores, queryWordIndex, { overlap: 0, prefix: queryWord.length, bk: 0 })
      }
    }
  }
  debug.trieTime = performance.now() - trieStart

  noNewCards = fuzzyResults.size >= resultsNeeded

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

        // As above, only mark the card as matched once it is scored.
        if (noNewCards && !fuzzyResults.has(card.id)) {
          continue
        }
        if (!filter(card)) {
          continue
        }
        cardsFromQueryWord.add(card.id)

        const scores = getOrCreateFuzzyScores(card)
        recordWordMatch(scores, queryWordIndex, word)
        addSingleWordScore(scores, queryWordIndex, { overlap: 0, prefix: 0, bk: bkQuality(queryWord, word, distance) })
      }
    }
  }
  debug.bkTreeTime = performance.now() - bkTreeStart

  // 3.4 Groups of adjacent query words joined together, longest group first.
  // Users may put a space inside a single word of a card name, e.g. "doom caliber" for "Doomcaliber Knight".
  // This is only needed when the words on their own don't find a card matching every query word: for "doom caliber"
  // many cards have "doom", but none has both words. Queries the single words already answer skip this stage.
  // Groups may add new cards (up to MAX_NEW_GROUP_CARDS) even once there are enough candidates, as the card they find
  // (Doomcaliber Knight) may not be a candidate yet.
  // A group match is scored as if its words had matched separately: every word but the last matches exactly,
  // and the last word matches exactly, as a prefix, or fuzzily.
  const joinStart = performance.now()
  const wordsAlreadyAnswered = someResultHasEveryWord(resultSet, index, queryWords)
    || someCandidateMatchesEveryWord(fuzzyResults.values())
  if (queryWords.length >= 2 && !wordsAlreadyAnswered) {
    for (let groupSize = queryWords.length; groupSize >= 2; groupSize--) {
      for (let first = 0; first + groupSize <= queryWords.length; first++) {
        const joined = queryWords.slice(first, first + groupSize).join("")
        const lastWord = queryWords[first + groupSize - 1]

        // Exact matches on the joined words.
        const exactParts = { overlap: groupSize, prefix: 0, bk: 0 }
        for (const card of words.get(joined) ?? []) {
          if (claimGroup(card, first, groupSize, exactParts)) {
            const scores = getOrCreateFuzzyScores(card)
            recordGroupMatch(scores, first, groupSize, joined)
            addToTotals(scores, exactParts)
          }
        }

        // Prefix matches, e.g. "doom cal" for "doomcaliber".
        const prefixParts = { overlap: groupSize - 1, prefix: lastWord.length, bk: 0 }
        for (const word of searchTrie(wordTrie, joined)) {
          for (const card of words.get(word) ?? []) {
            if (claimGroup(card, first, groupSize, prefixParts)) {
              const scores = getOrCreateFuzzyScores(card)
              recordGroupMatch(scores, first, groupSize, word)
              addToTotals(scores, prefixParts)
            }
          }
        }

        // Fuzzy matches, e.g. "doom calibre" for "doomcaliber".
        // The distance must be less than the length of every word in the group. Otherwise a single word would match
        // by dropping the others, e.g. "d prison" would match "prison" and stop "d" being scored as a prefix.
        // A group fuzzy match also earns overlap credit like an exact word, so it is held to a stricter distance than
        // a single word: one edit per 5 letters. e.g. "doomcalibre" may be 2 edits away, but "daradv" may not match
        // "parade".
        const shortestWordLength = Math.min(...queryWords.slice(first, first + groupSize).map((word) => word.length))
        const maxDistance = Math.min(MAX_BK_DISTANCE, Math.floor(joined.length / 5), shortestWordLength - 1)

        // A distance of 0 only finds the joined words themselves, which the exact match above already found,
        // so skip the BK-tree search. This happens for short joins and groups containing a one-letter word.
        if (maxDistance === 0) {
          continue
        }

        for (const { word, distance } of searchBKTree(wordTree, joined, maxDistance)) {
          const fuzzyParts = { overlap: groupSize - 1, prefix: 0, bk: bkQuality(joined, word, distance) }
          for (const card of words.get(word) ?? []) {
            if (claimGroup(card, first, groupSize, fuzzyParts)) {
              const scores = getOrCreateFuzzyScores(card)
              recordGroupMatch(scores, first, groupSize, word)
              addToTotals(scores, fuzzyParts)
            }
          }
        }
      }
    }
  }
  debug.joinTime = performance.now() - joinStart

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

/**
 * Whether any card already in the results (e.g. from an exact name match) contains every query word as a word.
 * Fuzzy matching skips cards that are already results, so they aren't among its candidates.
 */
function someResultHasEveryWord(resultSet: Set<number>, index: Index, queryWords: string[]): boolean {
  for (const id of resultSet) {
    const card = index.cards.get(id)
    if (card === undefined) {
      throw new Error(`Result card with id ${id} is missing from the index`)
    }
    if (queryWords.every((word) => Object.hasOwn(card.wordSpans, word))) {
      return true
    }
  }
  return false
}

/**
 * Whether any candidate has a match (exact, prefix or fuzzy) for every query word.
 * When one does, the query words have been answered on their own, so joining them into groups isn't needed.
 */
function someCandidateMatchesEveryWord(candidates: Iterable<FuzzyCardScores<Searchable>>): boolean {
  for (const scores of candidates) {
    if (scores.inputToPossibleSpans.every((spans) => spans.length > 0)) {
      return true
    }
  }
  return false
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
  const spans = spansOfWord(cardScores.card.wordSpans, queryWordInterpreted)
  if (spans === undefined) {
    return
  }

  // Get reference to candidates so we can add more
  const candidates = cardScores.inputToPossibleSpans[queryWordIndex]

  // Find spans for the given word. Could be more than one if the word appears twice in the card name.
  candidates.push(...spans)
}

/**
 * A span matched by a group of joined query words. The same object is recorded against every query word in the group.
 */
type GroupSpan = WordSpan & { queryGroup: true }

/**
 * Records that a group of adjacent query words, joined together, matched a word in the card name.
 * @param cardScores Scores for a card
 * @param first The position of the group's first query word in the input
 * @param size The number of query words in the group
 * @param word The word in the card name that the joined query words matched
 */
function recordGroupMatch(
  cardScores: FuzzyCardScores<Searchable>,
  first: number,
  size: number,
  word: string,
) {
  const spans = spansOfWord(cardScores.card.wordSpans, word)
  if (spans === undefined) {
    return
  }

  for (const span of spans) {
    const groupSpan: GroupSpan = { ...span, queryGroup: true }
    for (let position = first; position < first + size; position++) {
      cardScores.inputToPossibleSpans[position].push(groupSpan)
    }
  }
}

/**
 * Compute how many query words can be matched in left-to-right order.
 *
 * We greedily choose the earliest card-word position for each query word that
 * still comes after the previous chosen position. The result is a score that
 * prefers cards where the candidate matches preserve the input word order.
 *
 * Also returns the coverage: how many word positions of the card name the chosen spans cover.
 * A whole word covers 1 and a compound word part (e.g. "dandy" in "dandylion") covers less,
 * so matches on whole words can be preferred over matches on parts of words.
 */
function orderedMatchScore(
  orderedMatchCandidates: WordSpan[][],
  debug: SearchDebugInfo,
): { score: number; coverage: number } {
  const orderStart = performance.now()

  let previousEnd = 0
  let previousMatch: WordSpan | undefined
  let score = 0
  let coverage = 0

  for (const candidates of orderedMatchCandidates) {
    // The later words of a joined group continue the group's match rather than needing a span of their own.
    if (
      previousMatch !== undefined
      && "queryGroup" in previousMatch
      && candidates.includes(previousMatch)
    ) {
      score += 1
      continue
    }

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
    coverage += bestMatch.end - bestMatch.start
    previousEnd = bestMatch.end
    previousMatch = bestMatch
  }

  debug.orderTime += performance.now() - orderStart

  return { score, coverage }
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
  /** Computed lazily while sorting, as it is only needed to break ties. */
  orderedQuality?: { score: number; coverage: number }
  prefixQuality: number
  bkQuality: number

  /**
   * Record of index of input word to a list of possible spans that it matches.
   */
  inputToPossibleSpans: WordSpan[][]

  /**
   * For each query word, what single-word matches added to the totals above.
   * Kept so that a group of joined query words can replace them when it explains those words better.
   */
  singleWordParts: ScoreParts[]
}

/**
 * What a match adds to a card's scores, in the order the sort compares them.
 */
type ScoreParts = {
  overlap: number
  prefix: number
  bk: number
}

function emptyScoreParts(): ScoreParts {
  return { overlap: 0, prefix: 0, bk: 0 }
}

/**
 * Compares two sets of score parts in the order the sort uses: overlap, then prefix, then BK-tree quality.
 * @returns A positive number if a is better, negative if b is better, or 0 if they are equal.
 */
function compareScoreParts(a: ScoreParts, b: ScoreParts): number {
  return a.overlap - b.overlap || a.prefix - b.prefix || a.bk - b.bk
}

/**
 * Adds score parts to a card's totals. Pass a negative sign to take them away again.
 */
function addToTotals(scores: FuzzyCardScores<Searchable>, parts: ScoreParts, sign: 1 | -1 = 1) {
  scores.overlapTotal += sign * parts.overlap
  scores.prefixQuality += sign * parts.prefix
  scores.bkQuality += sign * parts.bk
}

/**
 * Records a single query word's match for a card, in its totals and against the query word's position.
 */
function addSingleWordScore(scores: FuzzyCardScores<Searchable>, position: number, parts: ScoreParts) {
  addToTotals(scores, parts)
  const recorded = scores.singleWordParts[position]
  recorded.overlap += parts.overlap
  recorded.prefix += parts.prefix
  recorded.bk += parts.bk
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
    singleWordParts: Array.from({ length: queryWordCount }, emptyScoreParts),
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
    a.orderedQuality ??= orderedMatchScore(a.inputToPossibleSpans, debug)
    b.orderedQuality ??= orderedMatchScore(b.inputToPossibleSpans, debug)
    if (a.orderedQuality.score !== b.orderedQuality.score) {
      return b.orderedQuality.score - a.orderedQuality.score
    }

    // Prefer cards where the ordered matches cover more of the name's words,
    // e.g. "dandy" matching the whole word in "Dandy Whitelion" over part of the word in "Dandylion".
    if (a.orderedQuality.coverage !== b.orderedQuality.coverage) {
      return b.orderedQuality.coverage - a.orderedQuality.coverage
    }

    // Prefer names that are similar in length to the input.
    if (a.card.wordCount !== b.card.wordCount) {
      const queryLength = queryWords.length
      const aLengthDiff = Math.abs(a.card.wordCount - queryLength)
      const bLengthDiff = Math.abs(b.card.wordCount - queryLength)
      return aLengthDiff - bLengthDiff
    }

    // Otherwise sort by length
    const lengthDiff = a.card.name.length - b.card.name.length
    if (lengthDiff !== 0) {
      return lengthDiff
    }

    // Then alphabetically
    return a.card.name.localeCompare(b.card.name)
  })

  return items
}
