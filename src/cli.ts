import { defaultFetchArchetypes, defaultFetchCards, loadCardIndex } from "./cache/cache.ts"
import { Index } from "./search/indexing.ts"
import { debugInfoToString, findMatchesWithDebug } from "./search/search.ts"
import { CLI_ARCHETYPE_CACHE_FILE, CLI_CACHE_FILE, CLI_INDEX_CACHE_FILE, CLI_INDEX_CACHE_GZIP } from "./testing-config.ts"

const CTRL_C = 3
const ENTER = 13
const LINE_FEED = 10
const BACKSPACE = 8
const DELETE = 127
const PRINTABLE_START = 32
const PRINTABLE_END = 126

const encoder = new TextEncoder()
const ANSI_CLEAR_SCREEN = "\x1b[2J"
const ANSI_CURSOR_HOME = "\x1b[H"

async function main() {
  let query = ""
  const index = await loadCardIndex({
    cardDataCacheFile: CLI_CACHE_FILE,
    indexCacheFile: CLI_INDEX_CACHE_FILE,
    indexGzipCacheFile: CLI_INDEX_CACHE_GZIP,
    fetchCards: defaultFetchCards,
    archetypeCacheFile: CLI_ARCHETYPE_CACHE_FILE,
    fetchArchetypes: defaultFetchArchetypes,
  })

  await render(query, index)

  // Enable raw mode so each keystroke is delivered immediately.
  Deno.stdin.setRaw(true)
  try {
    const buffer = new Uint8Array(1)
    while (true) {
      const bytesRead = await Deno.stdin.read(buffer)
      if (!bytesRead) {
        break
      }

      const byte = buffer[0]
      if (byte === CTRL_C) {
        // Ctrl+C exits the interactive prompt.
        break
      }
      if (byte === ENTER || byte === LINE_FEED) {
        // Ignore Enter/line feed and keep editing the query inline.
        continue
      }
      if (byte === BACKSPACE || byte === DELETE) {
        // Handle Backspace/Delete by removing the last character.
        query = query.slice(0, -1)
      } else if (byte >= PRINTABLE_START && byte <= PRINTABLE_END) {
        // Append printable characters to the search query.
        query += String.fromCharCode(byte)
      } else {
        // Skip non-printable control characters.
        continue
      }

      await render(query, index)
    }
  } finally {
    Deno.stdin.setRaw(false)
    // Return the terminal to a clean prompt after exit.
    await Deno.stdout.write(encoder.encode("\n"))
  }
}

async function render(query: string, index: Index) {
  const lines = [
    `${ANSI_CLEAR_SCREEN}${ANSI_CURSOR_HOME}`,
    "Yu-Gi-Oh card search",
    "",
    `Search: ${query}`,
    "",
  ]

  if (query === "") {
    lines.push("Type to search card names. Press Ctrl+C to exit.")
  } else {
    const { results, debug } = findMatchesWithDebug(query, index)

    if (results.length === 0) {
      lines.push("No matches found.")
    } else {
      // Show the first 10 results to keep the display compact.
      for (const [index, match] of results.slice(0, 10).entries()) {
        lines.push(`${index + 1}. ${match.name}`)
      }
      if (results.length > 10) {
        lines.push(`...and ${results.length - 10} more results`)
      }
    }
    lines.push("")
    lines.push("Debug Info:")
    lines.push(debugInfoToString(debug!))
  }

  await Deno.stdout.write(encoder.encode(lines.join("\n")))
}

if (import.meta.main) {
  await main()
}
