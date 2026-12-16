import { assert, assertEquals, assertNotEquals } from "@std/assert"
import { defaultFetchIndexSources, loadCardIndex } from "../cache/cache.ts"
import { MAX_NEW_GROUP_CARDS } from "../config.ts"
import { Index } from "../indexer/indexing.ts"
import { CACHE_MAX_AGE, CLI_ADDITIONAL_WORDS_CACHE_FILE, CLI_CACHE_FILE } from "../testing-config.ts"
import { debugInfoToString, findMatchesWithDebug } from "./search.ts"
import { Searchable } from "./searchable.ts"

const debug = true

let testIndex: Promise<Index> | undefined

function loadTestIndex(): Promise<Index> {
  if (testIndex !== undefined) {
    return testIndex
  }

  // compute the index once
  // use cache cards but recreate the index
  testIndex = loadCardIndex({
    maxAgeMs: CACHE_MAX_AGE,
    cardDataCacheFile: CLI_CACHE_FILE,
    fetchIndexSources: defaultFetchIndexSources,
    additionalWordsCacheFile: CLI_ADDITIONAL_WORDS_CACHE_FILE,
  })

  return testIndex
}

/**
 * @param limit The most results to return. Defaults to the search's own limit.
 */
async function getMatches(
  query: string,
  filter?: (card: Searchable) => boolean,
  limit?: number,
): Promise<Searchable[]> {
  const matches = findMatchesWithDebug(query, await loadTestIndex(), filter, limit)

  if (debug) {
    console.info("Debug Info:", matches.debug.query)
    console.info(debugInfoToString(matches.debug))
    console.info("")
  }

  return matches.results
}

Deno.test(async function wholeName() {
  assertEquals((await getMatches("Dark Magician"))[0].name, "Dark Magician")
  assertEquals((await getMatches("Sangan"))[0].name, "Sangan")
})

Deno.test(async function normalisation() {
  assertEquals((await getMatches("relinquished"))[0].name, "Relinquished")
  assertEquals((await getMatches("dark bribe"))[0].name, "Dark Bribe")
  assertEquals((await getMatches("koaki meiru drago"))[0].name, "Koa'ki Meiru Drago")
})

Deno.test(async function nonAscii() {
  const resultNames = (await getMatches("ur"))
    .map((card) => card.name)

  assert(resultNames.includes("Beast Machine King Barbaros Ür"))
  assert(resultNames.includes("Machine Lord Ur"))
})

Deno.test(async function outputIds() {
  assertEquals((await getMatches("Dark Magician"))[0].id, 46986414)
})

Deno.test(async function initials_best() {
  assertEquals((await getMatches("redmd"))[0].name, "Red-Eyes Darkness Metal Dragon")
  assertEquals((await getMatches("dad"))[0].name, "Dark Armed Dragon")
  assertEquals((await getMatches("jd"))[0].name, "Judgment Dragon")
  assertEquals((await getMatches("coth"))[0].name, "Call of the Haunted")
})

Deno.test(async function wordOverlaps() {
  assertEquals((await getMatches("ryko"))[0].name, "Ryko, Lightsworn Hunter")
})
Deno.test(async function twoWordOverlaps() {
  assertEquals((await getMatches("mega hamster"))[0].name, "Super-Nimble Mega Hamster")
  assertEquals((await getMatches("blackwing flame"))[0].name, "Blackwing - Shura the Blue Flame")
})
Deno.test(async function fuzzyWordOverlaps() {
  assertEquals((await getMatches("mystci tomatto"))[0].name, "Mystic Tomato")
  assertEquals((await getMatches("mega ham"))[0].name, "Super-Nimble Mega Hamster")
})
Deno.test(async function wordOverlaps_preferLongerWords() {
  const armedD_results = await getMatches("armed d")

  for (const result of armedD_results) {
    assert("armed" in result.wordSpans)
  }
})
Deno.test(async function wordOverlaps_followedByPrefix() {
  const armedD_results = await getMatches("armed d")
  assert(armedD_results[0].name.includes("Armed D"))

  const maliciousB_results = await getMatches("malicious b")
  assertEquals(maliciousB_results[0].name, "Evil HERO Malicious Bane")
})

Deno.test(async function wordOverlaps_whole_whole() {
  const twoWords = await getMatches("of spirit")
  assertEquals(twoWords[0].name, "Rite of Spirit")
})

Deno.test(async function wordOverlaps_prefix_whole() {
  const twoWords = await getMatches("D prison")
  assertEquals(twoWords[0].name, "Dimensional Prison")
})

Deno.test(async function wordOverlaps_orderMatters_prefix_whole_2() {
  const twoWords = await getMatches("hero h")
  assertEquals(twoWords[0].name, "Hero Heart")
})

Deno.test(async function wordOverlaps_orderMatters_levenshtein_whole() {
  // typoed with an extra d at the end
  const twoWords = await getMatches("reinforced truth")
  assertEquals(twoWords[0].name, "Reinforce Truth")
})

Deno.test(async function wordOverlaps_orderMatters_prefix_prefix() {
  const darkAdvance1 = await getMatches("dar adv")
  assertEquals(darkAdvance1[0].name, "Dark Advance")
  assertEquals(darkAdvance1[1].name, "Advanced Dark")

  const darkAdvance2 = await getMatches("adv dar")
  assertEquals(darkAdvance2[0].name, "Advanced Dark")
  assertEquals(darkAdvance2[1].name, "Dark Advance")
})

Deno.test(async function wordOverlaps_orderMatters_whole_prefix() {
  const fogKing1 = await getMatches("fog kin")
  assertEquals(fogKing1[0].name, "Fog King")
  assertEquals(fogKing1[1].name, "King Fog")
})

Deno.test(async function wordOverlaps_orderMatters_prefix_whole() {
  const fogKing2 = await getMatches("kin fog")
  assertEquals(fogKing2[0].name, "King Fog")
  assertEquals(fogKing2[1].name, "Fog King")
})

Deno.test(async function wordOverlaps_orderMatters_whole_levenshtein() {
  const twoWords = await getMatches("card troper")
  assertEquals(twoWords[0].name, "Card Trooper")
})

Deno.test(async function partialWord_dandy() {
  const results = await getMatches("dandy")
  assertEquals(results[0].name, "Dandy Whitelion")
  assertEquals(results[1].name, "Dandylion")
})
Deno.test(async function partialWordMatchOrder() {
  const results = await getMatches("breed")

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
  const results = await getMatches("chs gred")
  assertEquals(results[0].name, "Chaos Greed")
})

Deno.test(async function fuzzyOneWord() {
  const oneWord = await getMatches("bred")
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
  const twoWords = await getMatches("yummy snatch")
  assertEquals(twoWords[0].name, "Yummy★Snatchy")
})

Deno.test(async function prefix_nameIsOneWord() {
  const results = await getMatches("misce")
  assertEquals(results[0].name, "Miscellaneousaurus")
})

Deno.test(async function prefix_nameIsTwoWords() {
  const resultsDarkIllusion = await getMatches("dark ill")
  assertEquals(resultsDarkIllusion[0].name, "Dark Illusion")

  const resultsGearframe = await getMatches("machina g")
  assertEquals(resultsGearframe[0].name, "Machina Gearframe")
})

Deno.test(async function prefix_partWayThroughName() {
  const results = await getMatches("fire fist sn")
  assertEquals(results[0].name, "Brotherhood of the Fire Fist - Snake")
})

Deno.test(async function prefix_twoAbbreviations() {
  const results = await getMatches("armag k")
  assertEquals(results[0].name, "Armageddon Knight")
})

Deno.test(async function ngrams_interplanetarypurplythorny() {
  // not a prefix
  // too many characters different for levenshtein
  const results = await getMatches("nterpl")
  assertEquals(results[0].name, "Interplanetarypurplythorny Beast")
  assertEquals(results[1].name, "Interplanetarypurplythorny Dragon")
})

Deno.test(async function ngrams_dandylion() {
  const results = await getMatches("dndylin")
  assertEquals(results[0].name, "Dandylion")
})

Deno.test(async function prefer_closerToNumberOfWords() {
  const results = await getMatches("chaos")
  assertNotEquals(results.length, 0)

  // This shows we're not preferring  "Arcana Force Ex - The Chaos Ruler" due to the alphabet.
  // We want to prefer words closer to the input number of words.
  // Uses wordCount rather than the number of word spans, because spans also include alternative forms of words
  // (hyphenated combinations and compound word parts).
  for (const result of results) {
    assertEquals(result.wordCount, 2)
  }
})

Deno.test(async function hyphens_dboyz() {
  assertEquals((await getMatches("dboyz"))[0].name, "D-Boyz")
  assertEquals((await getMatches("d boyz"))[0].name, "D-Boyz")
})
Deno.test(async function hyphens_dboyz_hyphenated() {
  assertEquals((await getMatches("d-boyz"))[0].name, "D-Boyz")
})
Deno.test(async function hyphens_d_boyz() {
  assertEquals((await getMatches("d boyz"))[0].name, "D-Boyz")
})

Deno.test(async function hyphens_refusion_hyphenated() {
  const refusionWithHyphenResults = await getMatches("re-fusion")
  assertEquals(refusionWithHyphenResults[0].name, "Re-Fusion")
})
Deno.test(async function hyphens_refusion() {
  const refusionResults = await getMatches("refusion")
  assertEquals(refusionResults[0].name, "Re-Fusion")
})
Deno.test(async function hyphens_re_fusion() {
  const refusionResults = await getMatches("re fusion")
  assertEquals(refusionResults[0].name, "Re-Fusion")
})

Deno.test(async function hyphens_hard_zeromax_hyphenated() {
  const zeromaxWithHyphenResults = await getMatches("zero-max")
  assertEquals(zeromaxWithHyphenResults[0].name, "ZERO-MAX")
})
Deno.test(async function hyphens_hard_zeromax() {
  const zeromaxResults = await getMatches("zeromax")
  assertEquals(zeromaxResults[0].name, "ZERO-MAX")
})
Deno.test(async function hyphens_hard_zero_max() {
  const zeromaxResults = await getMatches("zero_max")
  assertEquals(zeromaxResults[0].name, "ZERO-MAX")
})
Deno.test(async function hyphens_doubleHyphen_mixedSpacing() {
  const results = await getMatches("mecha thunderking")
  assertEquals(results[0].name, "Super Anti-Kaiju War Machine Mecha-Thunder-King")
})
Deno.test(async function hyphens_doubleHyphen_latterPortion() {
  const results = await getMatches("alamode")
  assertEquals(results[0].name, "Madolche Puddingcess Chocolat-a-la-Mode")
})
Deno.test(async function hyphens_doubleHyphen_mixedSpacing_prefix() {
  const results = await getMatches("ghostrick goroun")
  assertEquals(results[0].name, "Ghostrick-Go-Round")
})

Deno.test(async function findMatches_querySplitsNameWord_findsDoomcaliberKnight() {
  // The user has split a single word of the card name with a space
  const results = await getMatches("doom caliber")
  assertEquals(results[0].name, "Doomcaliber Knight")
})
Deno.test(async function findMatches_querySplitsNameWordWithTypo_findsDoomcaliberKnight() {
  // The user has split a single word of the card name with a space, and used the British spelling of "caliber"
  const results = await getMatches("doom calibre")
  assertEquals(results[0].name, "Doomcaliber Knight")
})
Deno.test(async function findMatches_querySplitsUnfinishedNameWord_findsDoomcaliberKnight() {
  // The user has split a single word of the card name with a space, and hasn't finished typing
  const results = await getMatches("doom cal")
  assertEquals(results[0].name, "Doomcaliber Knight")
})
// "Minefieldriller" is "minefield" and "driller" sharing their "d", so splitting the name never gives both words.
Deno.test(async function findMatches_querySplitsSharedLetterWord_findsMinefieldriller() {
  // The user has typed the two words the name is made from
  const results = await getMatches("minefield driller")
  assertEquals(results[0].name, "Minefieldriller")
})
Deno.test(async function findMatches_querySplitsSharedLetterWordAndItsFirstPart_findsMinefieldriller() {
  // The user has also split "minefield"
  const results = await getMatches("mine field driller")
  assertEquals(results[0].name, "Minefieldriller")
})
Deno.test(async function findMatches_querySplitsNameWordBeforeSharedLetter_findsMinefieldriller() {
  // The user has split the name at a word boundary that leaves the shared letter in place
  const results = await getMatches("mine fieldriller")
  assertEquals(results[0].name, "Minefieldriller")
})
// Game names often join two words that share letters where they meet.
Deno.test(async function findMatches_querySplitsSharedLetterWord_findsLinkuriboh() {
  const results = await getMatches("link kuriboh")
  assertEquals(results[0].name, "Linkuriboh")
})
Deno.test(async function findMatches_querySplitsSharedLetterWord_findsJunkuriboh() {
  const results = await getMatches("junk kuriboh")
  assertEquals(results[0].name, "Junkuriboh")
})
Deno.test(async function findMatches_querySplitsWordSharingTwoLetters_findsOjamagic() {
  // "ojama" and "magic" share "ma"
  const results = await getMatches("ojama magic")
  assertEquals(results[0].name, "Ojamagic")
})
Deno.test(async function findMatches_querySplitsAdditionalWordAndEnglishWord_findsWattuna() {
  // Neither "watt" nor "tuna" is a word on its own in any card name
  const results = await getMatches("watt tuna")
  assertEquals(results[0].name, "Wattuna")
})
// The tests above also pass without compound word splitting, as search joins adjacent query words together.
// These type the parts in an order that joining can't answer, so they need the name to have been split.
Deno.test(async function findMatches_secondPartThenOtherWord_findsDoomcaliberKnight() {
  const results = await getMatches("caliber knight")
  assertEquals(results[0].name, "Doomcaliber Knight")
})

Deno.test(async function findMatches_sharedLetterPartsReversed_findsOjamagic() {
  const results = await getMatches("magic ojama")
  assertEquals(results[0].name, "Ojamagic")
})

Deno.test(async function findMatches_additionalWordAndEnglishWordReversed_findsWattuna() {
  const results = await getMatches("tuna watt")
  assertEquals(results[0].name, "Wattuna")
})

Deno.test(async function findMatches_wordAlsoInsideOtherWords_exactNameFirst() {
  // Given many names containing "kuriboh" as part of a word (e.g. "Linkuriboh"),
  // when searching for "kuriboh",
  // then the card named exactly that comes first.
  const results = await getMatches("kuriboh")
  assertEquals(results[0].name, "Kuriboh")
})
Deno.test(async function findMatches_wordInsideOtherWordsWithHigherLimit_findsThoseNames() {
  // Given names that contain "kuriboh" as part of a word, such as "Linkuriboh" and "Junkuriboh",
  // when searching for "kuriboh" with room for more than the default 8 results,
  // then those names are found too.
  const resultNames = (await getMatches("kuriboh", undefined, 40)).map((card) => card.name)
  assert(resultNames.includes("Linkuriboh"), "Linkuriboh not found")
  assert(resultNames.includes("Junkuriboh"), "Junkuriboh not found")
})
Deno.test(async function findMatches_wordAlsoInsideOtherWords_prefersWholeWordNames() {
  // Given more than 8 names with "kuriboh" as a whole word, and many more with it as part of a word,
  // when searching for "kuriboh",
  // then the results are all names with the whole word, ahead of names like "Linkuriboh".
  const results = await getMatches("kuriboh")
  for (const result of results) {
    assert(/\bkuriboh\b/i.test(result.name), `${result.name} doesn't contain "kuriboh" as a whole word`)
  }
})
Deno.test(async function findMatches_queryJoinsNameWords_findsElementalHeroShadowMist() {
  // The user has joined two words of the card name together without a space
  const results = await getMatches("shadowmist")
  assertEquals(results[0].name, "Elemental HERO Shadow Mist")
})

Deno.test(async function repeated_word_monster_reborn_reborn() {
  const results = await getMatches("monster reborn r")
  assertEquals(results[0].name, "Monster Reborn Reborn")

  const resultsExact = await getMatches("monster reborn reborn")
  assertEquals(resultsExact[0].name, "Monster Reborn Reborn")
})

Deno.test(async function repeated_word_whole_prefix() {
  const results = await getMatches("counter count")
  assertEquals(results[0].name, "Counter Counter")
})

Deno.test(async function repeated_word_whole_whole() {
  const results = await getMatches("wave wave")
  assertEquals(results[0].name, "Big Wave Small Wave")
})

Deno.test(async function custom_cydra() {
  const results = await getMatches("cydra")
  assertEquals(results[0].name, "Cyber Dragon")
})

// Each of these queries finds its card at a different stage of the search.
for (const [stage, query, name] of [
  ["exactName", "dark magician", "Dark Magician"],
  ["abbreviation", "cydra", "Cyber Dragon"],
  ["initials", "redmd", "Red-Eyes Darkness Metal Dragon"],
  ["wholeWord", "ryko", "Ryko, Lightsworn Hunter"],
  ["prefix", "misce", "Miscellaneousaurus"],
  ["typo", "card troper", "Card Trooper"],
  ["ngrams", "nterpl", "Interplanetarypurplythorny Beast"],
]) {
  Deno.test(`findMatches_filterRejectsCardFoundBy_${stage}_leavesItOut`, async () => {
    // Given the search finds the card when there is no filter
    const unfiltered = await getMatches(query)
    assert(unfiltered.some((card) => card.name === name), `${name} should be found without a filter`)

    // When the filter rejects that card, then it isn't found
    const filtered = await getMatches(query, (card) => card.name !== name)
    assert(filtered.every((card) => card.name !== name), `${name} should have been filtered out`)
  })
}

Deno.test(async function findMatches_filterRejectsBetterMatches_stillFillsResults() {
  // Given far more cards have the whole word "dark" than are shown, and "Darklord" cards only match it as a prefix,
  // when the filter only accepts Darklord cards,
  // then the rejected cards don't use up the room for candidates, and the results are all Darklord cards.
  const results = await getMatches("dark", (card) => card.name.startsWith("Darklord"))
  assertEquals(results.length, 8)
  assert(results.every((card) => card.name.startsWith("Darklord")))
})

Deno.test(async function findMatches_whenFiltering_ignoredCardsDontAffectLimitOnNumberOfGroupMatches() {
  // "d arklord" only finds Darklord cards by reading the two typed words as one: a "group" match.
  // A search adds at most MAX_NEW_GROUP_CARDS cards this way, although there are many more Darklord cards.
  const isDarklord = (card: Searchable) => "darklord" in card.wordSpans

  // Given a search without a filter, which finds as many Darklord cards as the limit allows
  const firstDarklords = (await getMatches("d arklord")).filter(isDarklord)
  assertEquals(firstDarklords.length, MAX_NEW_GROUP_CARDS)

  // When searching again with a filter that ignores those cards
  const ignoredIds = new Set(firstDarklords.map((card) => card.id))
  const results = await getMatches("d arklord", (card) => !ignoredIds.has(card.id))

  // Then the ignored cards don't count towards the limit, so just as many other Darklord cards are found
  const otherDarklords = results.filter(isDarklord)
  assertEquals(otherDarklords.length, MAX_NEW_GROUP_CARDS)
  assert(otherDarklords.every((card) => !ignoredIds.has(card.id)))
})
