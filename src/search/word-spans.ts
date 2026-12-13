import { normalise, wordise } from "./text.ts"

/**
 * A word and its start and end position within the string.
 * If a word is hyphenated, its start and end will span multiple other words.
 */
export type WordSpan = {
  word: string
  start: number
  end: number
}

/**
 * Record of words to spans for that word in the card name.
*/
// This is an object rather than a map because it should be faster as we have a small number of keys.
export type WordSpans = {
  [word: string]: WordSpan[]
}

/**
 * Adds a span to the spans of its word. @see spansOfWord
 */
export function addWordSpan(spans: WordSpans, span: WordSpan): void {
  if (Object.hasOwn(spans, span.word)) {
    spans[span.word].push(span)
  } else {
    spans[span.word] = [span]
  }
}

/**
 * Adds every span of the additions to the spans, changing the spans in place.
 */
export function addWordSpans(spans: WordSpans, additions: WordSpans): void {
  for (const word in additions) {
    for (const span of additions[word]) {
      addWordSpan(spans, span)
    }
  }
}

/**
 * The spans that cover one word position: single words and single hyphenated parts, not hyphenated words joined.
 */
export function oneWordSpans(spans: WordSpans): WordSpan[] {
  return Object.values(spans).flat().filter(span => span.end - span.start === 1)
}

/**
 * Splits a string into a list of word spans.
 * Counts hyphenated words both as a single word and as separate words.
 */
export function generateWordSpans(text: string): WordSpans {
  const spans: WordSpans = {}
  let position = 0

  for (const chunk of wordise(normalise(text))) {
    const parts = chunk.split("-").filter(Boolean)
    if (parts.length === 0) {
      continue
    }

    // Generate spans for all sub-combinations of consecutive parts.
    // e.g. "a-b-c" produces "a", "b", "c", "ab", "bc", "abc"
    for (let i = 0; i < parts.length; i++) {
      for (let j = i; j < parts.length; j++) {
        const word = parts.slice(i, j + 1).join("")
        addWordSpan(spans, {
          word,
          start: position + i,
          end: position + j + 1,
        })
      }
    }

    position += parts.length
  }

  return spans
}

/**
 * The spans of a word, or undefined if the word isn't in them.
 * Word spans are plain objects, so a word such as "constructor" would otherwise find an inherited member of Object.
 * Look words up with this (or Object.hasOwn) rather than by indexing.
 */
export function spansOfWord(spans: WordSpans, word: string): WordSpan[] | undefined {
  return Object.hasOwn(spans, word)
    ? spans[word]
    : undefined
}

