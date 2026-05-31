import { assertEquals } from "@std/assert"
import { prepareSearchableCard, SearchableCard } from "./data/types.ts"
import { buildCardIndex, indexFileToIndex, indexToFile } from "./search/indexing.ts"
import { findMatches } from "./search/search.ts"

type CustomCard = SearchableCard & {
  archetype: string
  searchOnlyTags: string[]
}

Deno.test(function preservesCustomFieldsThroughIndexAndSearch() {
  const cards: CustomCard[] = [
    prepareSearchableCard({
      id: 1,
      name: "Dark Magician",
      archetype: "Dark Magician",
      searchOnlyTags: ["starter"],
    }),
    prepareSearchableCard({
      id: 2,
      name: "Blue-Eyes White Dragon",
      archetype: "Blue-Eyes",
      searchOnlyTags: ["dragon"],
    }),
  ]

  const index = buildCardIndex(cards)
  const { results } = findMatches("dark magician", index)

  assertEquals(results[0].archetype, "Dark Magician")
  assertEquals(results[0].searchOnlyTags, ["starter"])
})

Deno.test(function preservesCustomFieldsThroughSerialization() {
  const cards: CustomCard[] = [
    prepareSearchableCard({
      id: 1,
      name: "Mystic Tomato",
      archetype: "Tomato",
      searchOnlyTags: ["plant"],
    }),
  ]

  const index = indexFileToIndex(indexToFile(buildCardIndex(cards)))
  const { results } = findMatches("mystic", index)

  assertEquals(results[0].archetype, "Tomato")
  assertEquals(results[0].words.has("mystic"), true)
})

Deno.test(async function browserEntrypointSmokeTest() {
  const browserSafe = await import("./search/mod.ts")

  assertEquals(typeof browserSafe.findMatches, "function")
  assertEquals(typeof browserSafe.buildCardIndex, "function")
  assertEquals("loadCardIndex" in browserSafe, false)
  assertEquals("fetchCardData" in browserSafe, false)
})
