import { assertEquals } from "@std/assert"
import { buildCardIndex } from "./search/indexing.ts"
import { findMatches } from "./search/search.ts"
import { newSearchable, Searchable } from "./search/types.ts"

const webPermissions: Deno.PermissionOptionsObject = {
  env: false,
  ffi: false,
  import: false,
  net: true,
  read: false,
  run: false,
  write: false,
  sys: false,
}

type CustomCard = Searchable & {
  archetype: string
  attack: number
}

Deno.test(async function searchCustomCards() {
  const cards: CustomCard[] = [
    {
      ...newSearchable(1, "Dark Magician"),
      archetype: "Dark Magician",
      attack: 2500,
    },
    {
      ...newSearchable(2, "Blue-Eyes White Dragon"),
      archetype: "Blue-Eyes",
      attack: 3000,
    },
  ]

  const index = buildCardIndex(cards)
  const { results } = findMatches("dark magician", index)

  assertEquals(results[0].archetype, "Dark Magician")
  assertEquals(results[0].attack, 2500)
})

Deno.test({
  name: "search",
  permissions: webPermissions,
  fn: async function () {
    const index = buildCardIndex([
      newSearchable(1, "Dark Magician"),
      newSearchable(2, "Blue-Eyes White Dragon"),
    ])

    const { results } = findMatches("dark magician", index)

    assertEquals(results[0].id, 1)
    assertEquals(results[0].name, "Dark Magician")
  }
})
