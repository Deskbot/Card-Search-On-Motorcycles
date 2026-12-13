import { assertEquals } from "@std/assert/equals"
import { boundedLevenshtein, levenshtein } from "./levenshtein.ts"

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
