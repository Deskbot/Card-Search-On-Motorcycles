import { loadCardIndex } from "../data/cache.ts"
import { fetchCardData, YuGiOhCardInfo } from "../data/data.ts"
import { Index } from "../search/indexing.ts"
import { CLI_CACHE_FILE, CLI_CACHE_PATH, CLI_INDEX_CACHE_FILE, CLI_INDEX_CACHE_GZIP } from "../testing-config.ts"
import { findMatches } from "./search.ts"

const PERF_PATH = "./perf"
const BASELINE_FILE = PERF_PATH + "/baseline.csv"
const LATEST_FILE = PERF_PATH + "/latest.csv"
const WARMUP_QUERY = "Dark Magician"
const ITERATIONS = 20

Deno.mkdirSync(CLI_CACHE_PATH, { recursive: true })
Deno.mkdirSync(PERF_PATH, { recursive: true })

let testIndex: Promise<Index<YuGiOhCardInfo>> | undefined

function loadTestIndex(): Promise<Index<YuGiOhCardInfo>> {
  testIndex ??= loadCardIndex({
    cardDataCacheFile: CLI_CACHE_FILE,
    indexCacheFile: CLI_INDEX_CACHE_FILE,
    indexGzipCacheFile: CLI_INDEX_CACHE_GZIP,
    fetchCards: fetchCardData,
  })
  return testIndex
}

type PerfCase = {
  comment: string
  query: string
  expected: string
}

type PerfResult = {
  id: string
  duration: number
}

const performanceCases: PerfCase[] = [
  { comment: "wholeName", query: "Dark Magician", expected: "Dark Magician" },
  { comment: "wholeName", query: "Sangan", expected: "Sangan" },
  { comment: "prefix", query: "misce", expected: "Miscellaneousaurus" },
  { comment: "prefix", query: "dark ill", expected: "Dark Illusion" },
  { comment: "prefix", query: "fire fist sn", expected: "Brotherhood of the Fire Fist - Snake" },
  { comment: "prefix", query: "machina g", expected: "Machina Gearframe" },
  { comment: "prefix", query: "arma k", expected: "Armageddon Knight" },
  { comment: "normalisation", query: "relinquished", expected: "Relinquished" },
  { comment: "normalisation", query: "dark bribe", expected: "Dark Bribe" },
  { comment: "normalisation", query: "koaki meiru drago", expected: "Koa'ki Meiru Drago" },
  { comment: "wordOverlap", query: "ryko", expected: "Ryko, Lightsworn Hunter" },
  { comment: "wordOverlap", query: "mega hamster", expected: "Super-Nimble Mega Hamster" },
  { comment: "fuzzyWordOverlap", query: "mystci tomatto", expected: "Mystic Tomato" },
  { comment: "fuzzyWordOverlap", query: "mega ham", expected: "Super-Nimble Mega Hamster" },
  { comment: "fuzzyWordOverlap", query: "malicious b", expected: "Evil HERO Malicious Bane" },
  { comment: "fuzzyWordOverlap", query: "reinforced truth", expected: "Reinforce Truth" },
  { comment: "fuzzyWordOverlap", query: "card troper", expected: "Card Trooper" },
  { comment: "fuzzyWordOverlap", query: "yummy snatch", expected: "Yummy★Snatchy" },
  { comment: "partialWord", query: "dandy", expected: "Dandy Whitelion" },
  { comment: "partialWord", query: "breed", expected: "Cross Breed" },
  { comment: "fuzzyTwoWords", query: "jm bred", expected: "Jam Breeding Machine" },
  { comment: "prefix", query: "armag k", expected: "Armageddon Knight" },
  { comment: "ngrams", query: "nterpl", expected: "Interplanetarypurplythorny Beast" },
  { comment: "initials", query: "redmd", expected: "Red-Eyes Darkness Metal Dragon" },
  { comment: "initials", query: "dad", expected: "Dark Armed Dragon" },
  { comment: "hyphens", query: "dboyz", expected: "D-Boyz" },
  { comment: "hyphens", query: "d boyz", expected: "D-Boyz" },
  { comment: "hyphens", query: "refusion", expected: "Re-Fusion" },
  { comment: "hyphens", query: "zeromax", expected: "ZERO-MAX" },
  { comment: "typos", query: "dandylin", expected: "Dandylion" },
  { comment: "typos", query: "bred", expected: "Cross Breed" },
  { comment: "typos", query: "jm bred", expected: "Jam Breeeding Machine" },
]

function parseCsv(text: string): Map<string, number> {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "")

  const header = lines.shift()
  if (!header || header !== "name,durationMs") {
    throw new Error("Invalid performance baseline format")
  }

  const map = new Map<string, number>()
  for (const line of lines) {
    const [name, duration] = line.split(",")
    if (!name || duration === undefined) continue
    map.set(name, Number(duration))
  }
  return map
}

function formatMs(value: number): string {
  return `${value.toFixed(2)}ms`
}

async function readBaseline(): Promise<Map<string, number>> {
  try {
    const csv = await Deno.readTextFile(BASELINE_FILE)
    return parseCsv(csv)
  } catch {
    console.warn("No valid baseline found")
    return new Map()
  }
}

async function writeCsv(
  filePath: string,
  results: PerfResult[],
): Promise<void> {
  const text = [
    "name,durationMs",
    ...results.map((result) => `${result.id},${result.duration}`),
  ].join("\n")
  await Deno.writeTextFile(filePath, text)
}

async function measureQuery(
  query: string,
  iterations = ITERATIONS,
): Promise<number> {
  const index = await loadTestIndex()
  let best = Number.POSITIVE_INFINITY
  for (let i = 0; i < iterations; i++) {
    const start = performance.now()
    findMatches(query, index)
    const duration = performance.now() - start
    if (duration < best) {
      best = duration
    }
  }
  return best
}

Deno.test({
  name: "performance regression",
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const baseline = await readBaseline()
    findMatches(WARMUP_QUERY, await loadTestIndex())

    const results: PerfResult[] = []

    for (const perfCase of performanceCases) {
      const duration = await measureQuery(perfCase.query)
      results.push({ id: perfCase.query, duration })
    }

    await writeCsv(LATEST_FILE, results)

    console.log("Performance results:")
    for (const result of results) {
      const baselineValue = baseline.get(result.id)

      let comparison: string
      if (baselineValue === undefined) {
        comparison = "(no baseline)"
      } else {
        const delta = result.duration - baselineValue
        const deltaPercent = (delta / baselineValue) * 100

        const baselineStr = `${formatMs(baselineValue)}`.padStart(8)
        const changeStr = `${delta >= 0 ? "+" : ""}${formatMs(delta)}`.padStart(
          10,
        )
        const deltaStr = `(${deltaPercent.toFixed(1)}%)`.padStart(10)
        comparison = `baseline=${baselineStr}, change=${changeStr} ${deltaStr}`
      }

      const recordName = `${result.id}`.padEnd(30)
      const durationStr = `${formatMs(result.duration)}`.padStart(8)
      console.log(`${recordName}: duration=${durationStr} ${comparison}`)
    }

    if (baseline.size === 0) {
      console.log(
        "No baseline data found. Saved latest performance measurements.",
      )
    }
  },
})
