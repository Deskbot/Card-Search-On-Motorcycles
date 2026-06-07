import { assert, assertEquals, assertNotEquals } from "@std/assert"
import { loadCardIndex } from "../data/cache.ts"
import { fetchCardData, YuGiOhCardInfo } from "../data/data.ts"
import { CACHE_MAX_AGE, CLI_CACHE_FILE } from "../testing-config.ts"
import { Index } from "./indexing.ts"
import { debugInfoToString, findMatches } from "./search.ts"

const debug = true

let testIndex: Promise<Index<YuGiOhCardInfo>> | undefined

function loadTestIndex(): Promise<Index<YuGiOhCardInfo>> {
  if (testIndex !== undefined) {
    return testIndex
  }

  // compute the index once
  // use cache cards but recreate the index
  testIndex = loadCardIndex({
    maxAgeMs: CACHE_MAX_AGE,
    cardDataCacheFile: CLI_CACHE_FILE,
    fetchCards: fetchCardData,
  })

  return testIndex
}

async function getMatches(query: string, showDebug = false): Promise<YuGiOhCardInfo[]> {
  const matches = findMatches(query, await loadTestIndex())

  if (showDebug) {
    console.info("Debug Info:", matches.debug.query)
    console.info(debugInfoToString(matches.debug))
    console.info("")
  }

  return matches.results
}

Deno.test(async function wholeName() {
  assertEquals((await getMatches("Dark Magician", debug))[0].name, "Dark Magician")
  assertEquals((await getMatches("Sangan",        debug))[0].name, "Sangan")
})

Deno.test(async function normalisation() {
  assertEquals((await getMatches("relinquished",      debug))[0].name, "Relinquished")
  assertEquals((await getMatches("dark bribe",        debug))[0].name, "Dark Bribe")
  assertEquals((await getMatches("koaki meiru drago", debug))[0].name, "Koa'ki Meiru Drago")
})

Deno.test(async function nonAscii() {
  const resultNames = (await getMatches("ur", debug))
    .map((card) => card.name)

  assert(resultNames.includes("Beast Machine King Barbaros Ür"))
  assert(resultNames.includes("Machine Lord Ur"))
})

Deno.test(async function outputIds() {
  assertEquals((await getMatches("Dark Magician", debug))[0].id, 46986414)
})

Deno.test(async function initials_best() {
  assertEquals((await getMatches("redmd", debug))[0].name, "Red-Eyes Darkness Metal Dragon")
  assertEquals((await getMatches("dad", debug))[0].name, "Dark Armed Dragon")
  assertEquals((await getMatches("jd", debug))[0].name, "Judgment Dragon")
  assertEquals((await getMatches("coth", debug))[0].name, "Call of the Haunted")
})

Deno.test(async function wordOverlaps() {
  assertEquals((await getMatches("ryko", debug))[0].name, "Ryko, Lightsworn Hunter")
})
Deno.test(async function twoWordOverlaps() {
  assertEquals((await getMatches("mega hamster", debug))[0].name, "Super-Nimble Mega Hamster")
  assertEquals((await getMatches("blackwing flame", debug))[0].name, "Blackwing - Shura the Blue Flame")
})
Deno.test(async function fuzzyWordOverlaps() {
  assertEquals((await getMatches("mystci tomatto", debug))[0].name, "Mystic Tomato")
  assertEquals((await getMatches("mega ham", debug))[0].name, "Super-Nimble Mega Hamster")
})
Deno.test(async function wordOverlaps_preferLongerWords() {
  const armedD_results = await getMatches("armed d", debug)

  for (const result of armedD_results) {
    assert("armed" in result.wordSpans)
  }
})
Deno.test(async function wordOverlaps_followedByPrefix() {
  const armedD_results = await getMatches("armed d", debug)
  assert(armedD_results[0].name.includes("Armed D"))

  const maliciousB_results = await getMatches("malicious b", debug)
  assertEquals(maliciousB_results[0].name, "Evil HERO Malicious Bane")
})

Deno.test(async function wordOverlaps_whole_whole() {
  const twoWords = await getMatches("of spirit", debug)
  assertEquals(twoWords[0].name, "Rite of Spirit")
})

Deno.test(async function wordOverlaps_prefix_whole() {
  const twoWords = await getMatches("D prison", debug)
  assertEquals(twoWords[0].name, "Dimensional Prison")
})

Deno.test(async function wordOverlaps_orderMatters_prefix_whole_2() {
  const twoWords = await getMatches("hero h", debug)
  assertEquals(twoWords[0].name, "Hero Heart")
})

Deno.test(async function wordOverlaps_orderMatters_levenshtein_whole() {
  // typoed with an extra d at the end
  const twoWords = await getMatches("reinforced truth", debug)
  assertEquals(twoWords[0].name, "Reinforce Truth")
})

Deno.test(async function wordOverlaps_orderMatters_prefix_prefix() {
  const darkAdvance1 = await getMatches("dar adv", debug)
  assertEquals(darkAdvance1[0].name, "Dark Advance")
  assertEquals(darkAdvance1[1].name, "Advanced Dark")

  const darkAdvance2 = await getMatches("adv dar", debug)
  assertEquals(darkAdvance2[0].name, "Advanced Dark")
  assertEquals(darkAdvance2[1].name, "Dark Advance")
})

Deno.test(async function wordOverlaps_orderMatters_whole_prefix() {
  const fogKing1 = await getMatches("fog kin", debug)
  assertEquals(fogKing1[0].name, "Fog King")
  assertEquals(fogKing1[1].name, "King Fog")
})

Deno.test(async function wordOverlaps_orderMatters_prefix_whole() {
  const fogKing2 = await getMatches("kin fog", debug)
  assertEquals(fogKing2[0].name, "King Fog")
  assertEquals(fogKing2[1].name, "Fog King")
})

Deno.test(async function wordOverlaps_orderMatters_whole_levenshtein() {
  const twoWords = await getMatches("card troper", debug)
  assertEquals(twoWords[0].name, "Card Trooper")
})

Deno.test(async function partialWord_dandy() {
  const results = await getMatches("dandy", debug)
  assertEquals(results[0].name, "Dandy Whitelion")
  assertEquals(results[1].name, "Dandylion")
})
Deno.test(async function partialWordMatchOrder() {
  const results = await getMatches("breed", debug)

  const crossBreedI = results.findIndex((card) => card.name === "Cross Breed")
  const jamI = results.findIndex((card) => card.name === "Jam Breeding Machine")
  const greedI = results.findIndex((card) => card.name === "Greed") // or anything like that

  assertNotEquals(crossBreedI, -1)
  assertNotEquals(jamI, -1)
  assertNotEquals(greedI, -1)

  assert(crossBreedI < jamI)
  assert(jamI < greedI)
})
Deno.test(async function doubleTypos() {
  const results = await getMatches("chs gred", debug)
  assertEquals(results[0].name, "Chaos Greed")
})

Deno.test(async function fuzzyOneWord() {
  const oneWord = await getMatches("bred", debug)
  const oneWordNames = oneWord.map(card => card.name)

  const crossBreedI = oneWordNames.indexOf("Cross Breed")
  const sunvineCrossBreedI = oneWordNames.indexOf("Sunvine Cross Breed")
  const redI = oneWordNames.findIndex(name => name.includes("Red"))

  assert(crossBreedI < redI)
  assert(sunvineCrossBreedI < redI)

  for (const card of oneWord) {
    assert("red" in card.wordSpans || "breed" in card.wordSpans)
  }
})

Deno.test(async function fuzzyTwoWords_whole_prefix() {
  // Prefer not to match "Snatch Steal". "Snatch" is more letters than "`Yummy`".
  // A good search would prefer a card with a globally better match.
  const twoWords = await getMatches("yummy snatch", debug)
  assertEquals(twoWords[0].name, "Yummy★Snatchy")
})

Deno.test(async function prefix_nameIsOneWord() {
  const results = await getMatches("misce", debug)
  assertEquals(results[0].name, "Miscellaneousaurus")
})

Deno.test(async function prefix_nameIsTwoWords() {
  const resultsDarkIllusion = await getMatches("dark ill", debug)
  assertEquals(resultsDarkIllusion[0].name, "Dark Illusion")

  const resultsGearframe = await getMatches("machina g", debug)
  assertEquals(resultsGearframe[0].name, "Machina Gearframe")
})

Deno.test(async function prefix_partWayThroughName() {
  const results = await getMatches("fire fist sn", debug)
  assertEquals(results[0].name, "Brotherhood of the Fire Fist - Snake")
})

Deno.test(async function prefix_twoAbbreviations() {
  const results = await getMatches("armag k", debug)
  assertEquals(results[0].name, "Armageddon Knight")
})

Deno.test(async function ngrams_interplanetarypurplythorny() {
  // not a prefix
  // too many characters different for levenshtein
  const results = await getMatches("nterpl", debug)
  assertEquals(results[0].name, "Interplanetarypurplythorny Beast")
  assertEquals(results[1].name, "Interplanetarypurplythorny Dragon")
})

Deno.test(async function ngrams_dandylion() {
  const results = await getMatches("dndylin", debug)
  assertEquals(results[0].name, "Dandylion")
})

Deno.test(async function prefer_closerToNumberOfWords() {
  const results = await getMatches("chaos", debug)
  assertNotEquals(results.length, 0)

  // This shows we're not preferring  "Arcana Force Ex - The Chaos Ruler" due to the alphabet.
  // We want to prefer words closer to the input number of words.
  for (const result of results) {
    assertEquals(Object.keys(result.wordSpans).length, 2)
  }
})

Deno.test(async function hyphens_dboyz() {
  assertEquals((await getMatches("dboyz", debug))[0].name, "D-Boyz")
  assertEquals((await getMatches("d boyz", debug))[0].name, "D-Boyz")
})
Deno.test(async function hyphens_dboyz_hyphenated() {
  assertEquals((await getMatches("d-boyz", debug))[0].name, "D-Boyz")
})
Deno.test(async function hyphens_d_boyz() {
  assertEquals((await getMatches("d boyz", debug))[0].name, "D-Boyz")
})

Deno.test(async function hyphens_refusion_hyphenated() {
  const refusionWithHyphenResults = await getMatches("re-fusion", debug)
  assertEquals(refusionWithHyphenResults[0].name, "Re-Fusion")
})
Deno.test(async function hyphens_refusion() {
  const refusionResults = await getMatches("refusion", debug)
  assertEquals(refusionResults[0].name, "Re-Fusion")
})
Deno.test(async function hyphens_re_fusion() {
  const refusionResults = await getMatches("re fusion", debug)
  assertEquals(refusionResults[0].name, "Re-Fusion")
})

Deno.test(async function hyphens_hard_zeromax_hyphenated() {
  const zeromaxWithHyphenResults = await getMatches("zero-max", debug)
  assertEquals(zeromaxWithHyphenResults[0].name, "ZERO-MAX")
})
Deno.test(async function hyphens_hard_zeromax() {
  const zeromaxResults = await getMatches("zeromax", debug)
  assertEquals(zeromaxResults[0].name, "ZERO-MAX")
})
Deno.test(async function hyphens_hard_zero_max() {
  const zeromaxResults = await getMatches("zero_max", debug)
  assertEquals(zeromaxResults[0].name, "ZERO-MAX")
})
Deno.test(async function hyphens_doubleHyphen_mixedSpacing() {
  const results = await getMatches("mecha thunderking", debug)
  assertEquals(results[0].name, "Super Anti-Kaiju War Machine Mecha-Thunder-King")
})
Deno.test(async function hyphens_doubleHyphen_latterPortion() {
  const results = await getMatches("alamode", debug)
  assertEquals(results[0].name, "Madolche Puddingcess Chocolat-a-la-Mode")
})
Deno.test(async function hyphens_doubleHyphen_mixedSpacing_prefix() {
  const results = await getMatches("ghostrick goroun", debug)
  assertEquals(results[0].name, "Ghostrick-Go-Round")
})

Deno.test(async function repeated_word_monster_reborn_reborn() {
  const results = await getMatches("monster reborn r", debug)
  assertEquals(results[0].name, "Monster Reborn Reborn")

  const resultsExact = await getMatches("monster reborn reborn", debug)
  assertEquals(resultsExact[0].name, "Monster Reborn Reborn")
})

Deno.test(async function repeated_word_whole_prefix() {
  const results = await getMatches("counter count", debug)
  assertEquals(results[0].name, "Counter Counter")
})

Deno.test(async function repeated_word_whole_whole() {
  const results = await getMatches("wave wave", debug)
  assertEquals(results[0].name, "Big Wave Small Wave")
})
