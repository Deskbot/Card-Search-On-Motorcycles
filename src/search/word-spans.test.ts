import { assertEquals } from "@std/assert"
import { tokeniseOrdered } from "./text.ts"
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
