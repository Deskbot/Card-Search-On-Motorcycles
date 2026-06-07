import { assertEquals } from "@std/assert"
import { tokeniseOrdered, tokenSpans } from "./text.ts"

Deno.test(function tokenSpans_repeatedWords() {
  assertEquals(tokenSpans("Big Wave Small Wave"), [
    { word: "big", start: 0, end: 1 },
    { word: "wave", start: 1, end: 2 },
    { word: "small", start: 2, end: 3 },
    { word: "wave", start: 3, end: 4 },
  ])
})

Deno.test(function tokenSpans_hyphenAliasesCoverSplitWords() {
  assertEquals(tokenSpans("Super-Nimble Mega Hamster"), [
    { word: "super", start: 0, end: 1 },
    { word: "nimble", start: 1, end: 2 },
    { word: "supernimble", start: 0, end: 2 },
    { word: "mega", start: 2, end: 3 },
    { word: "hamster", start: 3, end: 4 },
  ])
})

Deno.test(function tokeniseOrdered_preservesRepeatedQueryWords() {
  assertEquals(tokeniseOrdered("wave wave"), ["wave", "wave"])
  assertEquals(tokeniseOrdered("d-boyz"), ["d", "boyz"])
  assertEquals(tokeniseOrdered("dboyz"), ["dboyz"])
})
