import { assertEquals } from "@std/assert";
import { newSearchable } from "../search/searchable.ts";
import { compoundWordSpans, KnownWords } from "./compoundWords.ts";

/**
 * Known words for a test, in place of the words of every card name, the additional words and the English dictionary.
 * Each card word counts as appearing in one card name.
 */
function knownWords(
  cardWords: string[],
  { additionalWords = [], dictionary = [] }: { additionalWords?: string[]; dictionary?: string[] } = {},
): KnownWords {
  return {
    cardWords: new Map(cardWords.map((word) => [word, 1])),
    additionalWords: new Set(additionalWords),
    dictionary: new Set(dictionary),
  }
}

Deno.test(function compoundWordSpans_twoKnownWords_splitsWordPositionInHalf() {
  const card = newSearchable(1, "Doomcaliber Knight")

  const spans = compoundWordSpans(card, knownWords(["doom", "caliber", "knight"]))

  assertEquals(spans, {
    doom: [{ word: "doom", start: 0, end: 0.5 }],
    caliber: [{ word: "caliber", start: 0.5, end: 1 }],
  })
})

Deno.test(function compoundWordSpans_laterWord_keepsItsPosition() {
  const card = newSearchable(1, "Dark Doomcaliber")

  const spans = compoundWordSpans(card, knownWords(["doom", "caliber"]))

  assertEquals(spans, {
    doom: [{ word: "doom", start: 1, end: 1.5 }],
    caliber: [{ word: "caliber", start: 1.5, end: 2 }],
  })
})

Deno.test(function compoundWordSpans_partsShareLetters_splitsWithOverlap() {
  // "link" and "kuriboh" share the "k" in "linkuriboh".
  const card = newSearchable(1, "Linkuriboh")

  const spans = compoundWordSpans(card, knownWords(["link", "kuriboh", "linkuriboh"]))

  assertEquals(spans, {
    link: [{ word: "link", start: 0, end: 0.5 }],
    kuriboh: [{ word: "kuriboh", start: 0.5, end: 1 }],
  })
})

Deno.test(function compoundWordSpans_partsFromAdditionalWordsAndDictionary_splits() {
  // "watt" is only an additional word and "tuna" is only an English word.
  const card = newSearchable(1, "Wattuna")

  const spans = compoundWordSpans(card, knownWords([], { additionalWords: ["watt"], dictionary: ["tuna"] }))

  assertEquals(Object.keys(spans).sort(), ["tuna", "watt"])
})

Deno.test(function compoundWordSpans_dictionaryWord_notSplit() {
  // "password" is an ordinary word, even though "pass" and "sword" are both card words.
  const card = newSearchable(1, "Password")

  const spans = compoundWordSpans(card, knownWords(["pass", "sword"], { dictionary: ["password"] }))

  assertEquals(spans, {})
})

Deno.test(function compoundWordSpans_shortDictionaryOnlyPart_notSplit() {
  // "ant" is too short to trust from the dictionary alone, which is full of short words.
  const card = newSearchable(1, "Antlion")

  const spans = compoundWordSpans(card, knownWords([], { dictionary: ["ant", "lion"] }))

  assertEquals(spans, {})
})

Deno.test(function compoundWordSpans_hyphenatedWords_onlySplitsSingleWords() {
  // "doomcaliber" here is the two hyphenated words joined, so it is already covered by "doom" and "caliber".
  const card = newSearchable(1, "Doom-Caliber")

  const spans = compoundWordSpans(card, knownWords(["doom", "caliber"]))

  assertEquals(spans, {})
})

Deno.test(function compoundWordSpans_split_leavesCardUnchanged() {
  const card = newSearchable(1, "Doomcaliber Knight")
  const originalSpans = structuredClone(card.wordSpans)

  compoundWordSpans(card, knownWords(["doom", "caliber"]))

  assertEquals(card.wordSpans, originalSpans)
})
