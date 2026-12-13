import { assertEquals } from "@std/assert"
import { MultiMap } from "./multi-map.ts"

Deno.test(function append_newKey_startsList() {
  const map = new MultiMap<string, number>()

  map.append("a", 1)

  assertEquals(map.get("a"), [1])
})

Deno.test(function append_existingKey_addsToEndOfList() {
  const map = new MultiMap<string, number>()

  map.append("a", 1)
  map.append("a", 2)

  assertEquals(map.get("a"), [1, 2])
})
