import { assertEquals } from "@std/assert"
import { buildCardIndex } from "./indexer/buildIndex.ts"
import { deserializeIndex, serializeIndex } from "./indexer/indexing.ts"
import { findMatches } from "./search/search.ts"
import { newSearchable } from "./search/searchable.ts"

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

// Building the index is backend only, so it happens here, outside the test's browser-like permissions.
// The test receives it the way a browser would: serialized, then deserialized.
const indexFile = serializeIndex(buildCardIndex([
  newSearchable(1, "Dark Magician"),
  newSearchable(2, "Blue-Eyes White Dragon"),
]))

Deno.test({
  name: "search",
  permissions: webPermissions,
  fn: function () {
    const index = deserializeIndex(structuredClone(indexFile))

    const results = findMatches("dark magician", index)

    assertEquals(results[0].id, 1)
    assertEquals(results[0].name, "Dark Magician")
  }
})
