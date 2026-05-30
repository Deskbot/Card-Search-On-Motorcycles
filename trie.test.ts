import { assertEquals } from "@std/assert"
import { buildTrie, searchTrie } from "./trie.ts"

Deno.test("exact word as prefix returns the word", () => {
  const trie = buildTrie(new Set(["dark"]))
  assertEquals(searchTrie(trie, "dark"), ["dark"])
})

Deno.test("return descendants", () => {
  const trie = buildTrie(new Set(["darkness"]))
  assertEquals(searchTrie(trie, "d"), ["darkness"])
})

Deno.test("return direct children", () => {
  const trie = buildTrie(new Set(["da", "db", "dc"]))
  assertEquals(searchTrie(trie, "d").sort(), ["da", "db", "dc"].sort())
})

Deno.test("returns empty array for non-existent prefix", () => {
  const trie = buildTrie(new Set(["dark", "magician"]))
  assertEquals(searchTrie(trie, "xyz"), [])
})

Deno.test("empty prefix returns all words", () => {
  // Single-character words are directly under root — no intermediate nodes.
  const trie = buildTrie(new Set(["x", "y", "z"]))
  const results = searchTrie(trie, "")
  assertEquals(results.sort(), ["x", "y", "z"].sort())
})

Deno.test("empty trie returns empty array for any prefix", () => {
  const trie = buildTrie(new Set([]))
  assertEquals(searchTrie(trie, "a"), [])
  assertEquals(searchTrie(trie, ""), [])
})
