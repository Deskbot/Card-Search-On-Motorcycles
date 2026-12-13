/**
 * Lists every compound word split the index makes, so that the splits can be checked by eye.
 * Prints a tab-separated table to stdout: word, split, shared letters, and the card names containing the word.
 * Usage: deno task splits > splits.tsv
 */

import { defaultFetchIndexSources, loadIndexSources } from "../src/cache/cache.ts"
import { buildKnownWords, findCompoundSplits } from "../src/indexer/compoundWords.ts"
import { newSearchable } from "../src/search/searchable.ts"
import { CLI_ADDITIONAL_WORDS_CACHE_FILE, CLI_CACHE_FILE } from "../src/testing-config.ts"

const { cards: cardNames, additionalWords } = await loadIndexSources({
  cardDataCacheFile: CLI_CACHE_FILE,
  additionalWordsCacheFile: CLI_ADDITIONAL_WORDS_CACHE_FILE,
  fetchIndexSources: defaultFetchIndexSources,
})
// Make the cards as the index does, so that their word spans match its.
const cards = cardNames.map(({ id, name }) => newSearchable(id, name))
const knownWords = buildKnownWords(cards, additionalWords)

// Group card names by single word, so each word is only split once.
const namesByWord = new Map<string, string[]>()
for (const card of cards) {
  for (const [word, spans] of Object.entries(card.wordSpans)) {
    if (spans.some((span) => span.end - span.start === 1)) {
      const names = namesByWord.get(word) ?? []
      names.push(card.name)
      namesByWord.set(word, names)
    }
  }
}

const rows: string[] = []
const splitsByOverlap = new Map<number, number>()

for (const word of [...namesByWord.keys()].sort()) {
  for (const { left, right, overlap } of findCompoundSplits(word, knownWords)) {
    const shared = overlap === 0 ? "" : left.slice(-overlap)
    rows.push([word, `${left} + ${right}`, shared, namesByWord.get(word)!.join("; ")].join("\t"))
    splitsByOverlap.set(overlap, (splitsByOverlap.get(overlap) ?? 0) + 1)
  }
}

console.log(["word", "split", "shared", "cards"].join("\t"))
console.log(rows.join("\n"))

// The summary goes to stderr so it doesn't end up in a redirected table.
const summary = [...splitsByOverlap.entries()]
  .sort(([a], [b]) => a - b)
  .map(([overlap, count]) => `${count} sharing ${overlap} letter(s)`)
console.error(`${rows.length} splits of distinct words: ${summary.join(", ")}`)
