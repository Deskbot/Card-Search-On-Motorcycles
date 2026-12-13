import { assertThrows } from "@std/assert"
import { deserializeIndex, INDEX_FILE_VERSION, IndexFile } from "./indexing.ts"

Deno.test(function deserializeIndex_olderVersion_throws() {
  const indexFile: IndexFile = {
    version: INDEX_FILE_VERSION - 1,
    cards: {},
    exact: {},
    initials: {},
    words: {},
    ngrams: {},
    wordTree: { root: null },
    wordTrie: { root: { children: {} } },
  }

  assertThrows(() => deserializeIndex(indexFile), Error, "Rebuild the index")
})
