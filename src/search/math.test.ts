import { assertThrows } from "@std/assert"
import { assertEquals } from "@std/assert/equals"
import { median, percentile } from "../util/math.ts"

Deno.test(async function median_evenLength() {
    assertEquals(median([1,2,3,4]), 2.5)
    assertEquals(median([2,4,1,3]), 2.5)
})

Deno.test(async function median_oddLength() {
    assertEquals(median([1, 2, 3]), 2)
    assertEquals(median([2, 3, 1]), 2)
})

Deno.test(function percentile_ninetieth_nearestRank() {
    // Ninety percent of 1..10 are at or below 9, and of 1..20 at or below 18
    assertEquals(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 90), 9)
    assertEquals(percentile([20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1], 90), 18)
})

Deno.test(function percentile_hundredth_isMaximum() {
    assertEquals(percentile([3, 1, 2], 100), 3)
})

Deno.test(function percentile_invalidInput_throws() {
    assertThrows(() => percentile([], 90))
    assertThrows(() => percentile([1, 2], 0))
    assertThrows(() => percentile([1, 2], 101))
})
