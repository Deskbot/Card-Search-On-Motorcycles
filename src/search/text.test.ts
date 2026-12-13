import { assertEquals } from "@std/assert"
import { boundedLevenshtein, levenshtein, tokeniseOrdered } from "./text.ts"
import { getWordSpans, mergeWordSpans, spansOfWord } from "./word-spans.ts"

Deno.test(function tokenSpans_repeatedWords() {
  assertEquals(getWordSpans("Big Wave Small Wave"), {
    big: [{ word: "big", start: 0, end: 1 }],
    wave: [
      { word: "wave", start: 1, end: 2 },
      { word: "wave", start: 3, end: 4 }
    ],
    small: [{ word: "small", start: 2, end: 3 }],
  })
})

Deno.test(function tokenSpans_hyphenAliasesCoverSplitWords() {
  assertEquals(getWordSpans("Super-Nimble Mega Hamster"), {
    "supernimble": [{ word: "supernimble", start: 0, end: 2 }],
    "super": [{ word: "super", start: 0, end: 1 }],
    "nimble": [{ word: "nimble", start: 1, end: 2 }],
    "mega": [{ word: "mega", start: 2, end: 3 }],
    "hamster": [{ word: "hamster", start: 3, end: 4 }],
  })
})

Deno.test(function tokenSpans_multipleHyphens() {
  assertEquals(getWordSpans("Mecha-Thunder-King"), {
    mecha: [{ word: "mecha", start: 0, end: 1 }],
    thunder: [{ word: "thunder", start: 1, end: 2 }],
    king: [{ word: "king", start: 2, end: 3 }],
    mechathunder: [{ word: "mechathunder", start: 0, end: 2 }],
    thunderking: [{ word: "thunderking", start: 1, end: 3 }],
    mechathunderking: [{ word: "mechathunderking", start: 0, end: 3 }],
  })
})

Deno.test(function tokeniseOrdered_preservesRepeatedQueryWords() {
  assertEquals(tokeniseOrdered("wave wave"), ["wave", "wave"])
  assertEquals(tokeniseOrdered("d-boyz"), ["d", "boyz"])
  assertEquals(tokeniseOrdered("dboyz"), ["dboyz"])
})

Deno.test(function levenshtein_knownPairs_correctDistances() {
  assertEquals(levenshtein("kitten", "sitting"), 3)
  assertEquals(levenshtein("caliber", "calibre"), 2)
  assertEquals(levenshtein("", "abc"), 3)
  assertEquals(levenshtein("same", "same"), 0)
})

Deno.test(function boundedLevenshtein_withinBound_exactDistance() {
  assertEquals(boundedLevenshtein("doomcalibre", "doomcaliber", 2), 2)
  assertEquals(boundedLevenshtein("card", "cards", 1), 1)
})

Deno.test(function boundedLevenshtein_overBound_returnsBoundPlusOne() {
  // Over the bound by length difference alone, and by content
  assertEquals(boundedLevenshtein("ab", "abcdef", 2), 3)
  assertEquals(boundedLevenshtein("kitten", "sitting", 2), 3)
})

Deno.test(function levenshtein_afterLongerString_stillCorrect() {
  // Given the working rows are shared between calls and grow for long strings,
  // when a long pair is measured before and between short pairs,
  // then every result is unaffected by values left over from earlier calls.
  const long = "a".repeat(200)
  assertEquals(levenshtein("abc", "abd"), 1)
  assertEquals(levenshtein(long, long + "b"), 1)
  assertEquals(boundedLevenshtein(long, "a".repeat(199) + "c", 2), 1)
  assertEquals(levenshtein("abc", "abd"), 1)
  assertEquals(boundedLevenshtein("kitten", "sitting", 3), 3)
})

Deno.test(function getWordSpans_objectMemberName_recordedAsWord() {
  // "constructor" is also an inherited member of every plain object, which must not be mistaken for its spans.
  assertEquals(getWordSpans("Gadget Constructor")["constructor"], [{ word: "constructor", start: 1, end: 2 }])
})

Deno.test(function spansOfWord_objectMemberName_undefined() {
  assertEquals(spansOfWord(getWordSpans("Dark Magician"), "constructor"), undefined)
  assertEquals(spansOfWord(getWordSpans("Dark Magician"), "toString"), undefined)
})

Deno.test(function mergeWordSpans_sharedWord_combinesWithoutChangingEither() {
  const a = getWordSpans("Big Wave")
  const b = { wave: [{ word: "wave", start: 1.5, end: 2 }] }

  const merged = mergeWordSpans(a, b)

  assertEquals(merged["wave"], [{ word: "wave", start: 1, end: 2 }, { word: "wave", start: 1.5, end: 2 }])
  assertEquals(a["wave"], [{ word: "wave", start: 1, end: 2 }])
  assertEquals(b["wave"], [{ word: "wave", start: 1.5, end: 2 }])
})
