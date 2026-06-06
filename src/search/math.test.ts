import { assertEquals } from "@std/assert/equals"
import { median } from "./math.ts"

Deno.test(async function median_evenLength() {
    assertEquals(median([1,2,3,4]), 2.5)
    assertEquals(median([2,4,1,3]), 2.5)
})

Deno.test(async function median_oddLength() {
    assertEquals(median([1, 2, 3]), 2)
    assertEquals(median([2, 3, 1]), 2)
})
