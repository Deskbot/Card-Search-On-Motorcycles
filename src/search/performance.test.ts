import { assertEquals } from "@std/assert/equals"
import { defaultFetchArchetypes, defaultFetchCards, loadCardIndex } from "../cache/cache.ts"
import { Index } from "../search/indexing.ts"
import {
  CLI_ARCHETYPE_CACHE_FILE,
  CLI_CACHE_FILE,
  CLI_CACHE_PATH,
  CLI_INDEX_CACHE_FILE,
  CLI_INDEX_CACHE_GZIP,
} from "../testing-config.ts"
import { median, percentile } from "./math.ts"
import { findMatches } from "./search.ts"

const PERF_PATH = "./perf"
const BASELINE_FILE = PERF_PATH + "/baseline.csv"
const LATEST_FILE = PERF_PATH + "/latest.csv"
const ITERATIONS = 60

Deno.mkdirSync(CLI_CACHE_PATH, { recursive: true })
Deno.mkdirSync(PERF_PATH, { recursive: true })

let testIndex: Promise<Index> | undefined

function loadTestIndex(): Promise<Index> {
  testIndex ??= loadCardIndex({
    cardDataCacheFile: CLI_CACHE_FILE,
    indexCacheFile: CLI_INDEX_CACHE_FILE,
    indexGzipCacheFile: CLI_INDEX_CACHE_GZIP,
    fetchCards: defaultFetchCards,
    archetypeCacheFile: CLI_ARCHETYPE_CACHE_FILE,
    fetchArchetypes: defaultFetchArchetypes,
  })
  return testIndex
}

type PerfCases = {
  [suite: string]: {
    query: string,
    expected: string,
  }[]
}

type PerfResult = {
  id: string
  /** The median time over all iterations. This is what is compared with the baseline. */
  duration: number
  /**
   * The 90th percentile and the slowest time over all iterations.
   * These show how consistent a query is, e.g. how often garbage collection pauses slow it down.
   */
  p90: number
  max: number
}

const performanceCases: PerfCases = {
  wholeName: [
    { query: "Dark Magician", expected: "Dark Magician" },
    { query: "Sangan", expected: "Sangan" },
  ],

  prefix: [
    { query: "misce", expected: "Miscellaneousaurus" },
    { query: "dark ill", expected: "Dark Illusion" },
    { query: "fire fist sn", expected: "Brotherhood of the Fire Fist - Snake" },
    { query: "machina g", expected: "Machina Gearframe" },
    { query: "armag k", expected: "Armageddon Knight" },
  ],

  normalisation: [
    { query: "relinquished", expected: "Relinquished" },
    { query: "dark bribe", expected: "Dark Bribe" },
    { query: "koaki meiru drago", expected: "Koa'ki Meiru Drago" },
  ],

  wordOverlap: [
    { query: "ryko", expected: "Ryko, Lightsworn Hunter" },
    { query: "mega hamster", expected: "Super-Nimble Mega Hamster" },
  ],

  fuzzyWordOverlap: [
    { query: "mystci tomatto", expected: "Mystic Tomato" },
    { query: "mega ham", expected: "Super-Nimble Mega Hamster" },
    { query: "malicious b", expected: "Evil HERO Malicious Bane" },
    { query: "reinforced truth", expected: "Reinforce Truth" },
    { query: "card troper", expected: "Card Trooper" },
    { query: "yummy snatch", expected: "Yummy★Snatchy" },
  ],

  partialWord: [
    { query: "dandy", expected: "Dandy Whitelion" },
    { query: "breed", expected: "Cross Breed" },
  ],

  ngrams: [
    { query: "nterpl", expected: "Interplanetarypurplythorny Beast" }
  ],

  initials: [
    { query: "redmd", expected: "Red-Eyes Darkness Metal Dragon" },
    { query: "dad", expected: "Dark Armed Dragon" },
  ],

  hyphens: [
    { query: "dboyz", expected: "D-Boyz" },
    { query: "d boyz", expected: "D-Boyz" },
    { query: "refusion", expected: "Re-Fusion" },
    { query: "zeromax", expected: "ZERO-MAX" },
    { query: "mecha thunderking", expected: "Super Anti-Kaiju War Machine Mecha-Thunder-King" },
    { query: "alamode", expected: "Madolche Puddingcess Chocolat-a-la-Mode" },
    { query: "ghostrick goroun", expected: "Ghostrick-Go-Round" },
  ],

  spacing: [
    { query: "doom caliber", expected: "Doomcaliber Knight" },
    { query: "doom calibre", expected: "Doomcaliber Knight" },
    { query: "doom cal", expected: "Doomcaliber Knight" },
    { query: "minefield driller", expected: "Minefieldriller" },
    { query: "mine field driller", expected: "Minefieldriller" },
    { query: "mine fieldriller", expected: "Minefieldriller" },
    { query: "link kuriboh", expected: "Linkuriboh" },
    { query: "junk kuriboh", expected: "Junkuriboh" },
    { query: "ojama magic", expected: "Ojamagic" },
    { query: "watt tuna", expected: "Wattuna" },
    { query: "kuriboh", expected: "Kuriboh" },
    { query: "shadowmist", expected: "Elemental HERO Shadow Mist" },
  ],

  typos: [
    { query: "dandylin", expected: "Dandylion" },
    { query: "bred", expected: "Cross Breed" },
    { query: "chs gred", expected: "Chaos Greed" },
  ],

  repeatedWord: [
    { query: "counter count", expected: "Counter Counter" },
    { query: "monster reborn r", expected: "Monster Reborn Reborn" },
    { query: "wave wave", expected: "Big Wave Small Wave" },
  ]
}

function parseCsv(text: string): Map<string, number> {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "")

  // Older baselines only have the median duration; newer ones also have p90 and max columns, which aren't compared.
  const header = lines.shift()
  if (!header || (header !== "name,durationMs" && header !== "name,durationMs,p90Ms,maxMs")) {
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

async function writeCsv(filePath: string,results: PerfResult[]): Promise<void> {
  const text = [
    "name,durationMs,p90Ms,maxMs",
    ...results.map((result) => `${result.id},${result.duration},${result.p90},${result.max}`),
  ].join("\n")
  await Deno.writeTextFile(filePath, text)
}

async function runQuery(
  query: string,
  iterations = ITERATIONS,
): Promise<{ duration: number, p90: number, max: number, result: string }> {
  const index = await loadTestIndex()

  // warm up
  findMatches(query, index)

  // record durations

  let result = ""
  const durations: number[] = []

  for (let i = 0; i < iterations; i++) {
    const start = performance.now()
    const matches = findMatches(query, index)

    result = matches[0].name

    const duration = performance.now() - start
    durations.push(duration)
  }

  return { duration: median(durations), p90: percentile(durations, 90), max: percentile(durations, 100), result }
}

Deno.test({
  name: "performance regression",
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const baseline = await readBaseline()

    const results: PerfResult[] = []
    const expectationVsActuals: [string, string][] = []

    for (const suiteName in performanceCases) {
      const suite = performanceCases[suiteName]

      for (const perfCase of suite) {
        const { duration, p90, max, result } = await runQuery(perfCase.query)
        results.push({ id: perfCase.query, duration, p90, max })
        expectationVsActuals.push([perfCase.expected, result])
      }
    }

    await writeCsv(LATEST_FILE, results)

    results.sort((a, b) => baseline.get(b.id)! - baseline.get(a.id)!)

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
      const p90Str = `${formatMs(result.p90)}`.padStart(8)
      const maxStr = `${formatMs(result.max)}`.padStart(8)
      console.log(`${recordName}: duration=${durationStr} p90=${p90Str} max=${maxStr} ${comparison}`)
    }

    if (baseline.size === 0) {
      console.log(
        "No baseline data found. Saved latest performance measurements.",
      )
    }

    for (const [expectation, actual] of expectationVsActuals) {
      assertEquals(actual, expectation)
    }
  },
})
