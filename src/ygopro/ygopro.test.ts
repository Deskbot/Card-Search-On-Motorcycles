import { assertEquals } from "@std/assert"
import { fetchYgoProCards } from "./ygopro.ts"

const minimumYgoProResponse = {
  data: [
    {
      id: 46986414,
      name: "Dark Magician",
      type: "Normal Monster",
      humanReadableCardType: "Normal Monster",
      frameType: "normal",
      desc: "The ultimate wizard in terms of attack and defense.",
      race: "Spellcaster",
      ygoprodeck_url: "https://ygoprodeck.com/card/dark-magician-4007",
      card_images: [],
      card_prices: [],
    },
  ],
}

Deno.test("fetchYgoProCards builds language and misc query params", async () => {
  const capturedUrls: string[] = []
  const originalFetch = globalThis.fetch
  globalThis.fetch = (input) => {
    capturedUrls.push(String(input))

    return Promise.resolve(new Response(JSON.stringify(minimumYgoProResponse)))
  }

  try {
    await fetchYgoProCards({
      url: "https://example.com/cardinfo.php",
      language: "fr",
      misc: true,
    })
  } finally {
    globalThis.fetch = originalFetch
  }

  assertEquals(capturedUrls, ["https://example.com/cardinfo.php?language=fr&misc=yes"])
})

Deno.test("fetchYgoProCards leaves language unset for English", async () => {
  const capturedUrls: string[] = []
  const originalFetch = globalThis.fetch
  globalThis.fetch = (input) => {
    capturedUrls.push(String(input))

    return Promise.resolve(new Response(JSON.stringify(minimumYgoProResponse)))
  }

  try {
    await fetchYgoProCards({
      url: new URL("https://example.com/cardinfo.php?existing=1"),
    })
  } finally {
    globalThis.fetch = originalFetch
  }

  assertEquals(capturedUrls, ["https://example.com/cardinfo.php?existing=1"])
})

Deno.test("fetchYgoProCards can remove inherited misc params", async () => {
  const capturedUrls: string[] = []
  const originalFetch = globalThis.fetch
  globalThis.fetch = (input) => {
    capturedUrls.push(String(input))

    return Promise.resolve(new Response(JSON.stringify(minimumYgoProResponse)))
  }

  try {
    await fetchYgoProCards({
      url: "https://example.com/cardinfo.php?misc=yes&foo=bar",
      misc: false,
    })
  } finally {
    globalThis.fetch = originalFetch
  }

  assertEquals(capturedUrls, ["https://example.com/cardinfo.php?foo=bar"])
})

Deno.test("fetchYgoProCards builds format and release date query params", async () => {
  const capturedUrls: string[] = []
  const originalFetch = globalThis.fetch
  globalThis.fetch = (input) => {
    capturedUrls.push(String(input))

    return Promise.resolve(new Response(JSON.stringify(minimumYgoProResponse)))
  }

  try {
    await fetchYgoProCards({
      url: "https://example.com/cardinfo.php",
      format: "master duel",
      startdate: "2000-01-01",
      enddate: "2002-08-23",
      dateregion: "ocg",
    })
  } finally {
    globalThis.fetch = originalFetch
  }

  assertEquals(
    capturedUrls,
    ["https://example.com/cardinfo.php?format=master+duel&startdate=2000-01-01&enddate=2002-08-23&dateregion=ocg"],
  )
})

Deno.test("fetchYgoProCards builds all documented query params", async () => {
  const capturedUrls: string[] = []
  const originalFetch = globalThis.fetch
  globalThis.fetch = (input) => {
    capturedUrls.push(String(input))

    return Promise.resolve(new Response(JSON.stringify(minimumYgoProResponse)))
  }

  try {
    await fetchYgoProCards({
      url: "https://example.com/cardinfo.php?keep=1",
      language: "de",
      name: ["Baby Dragon", "Time Wizard"],
      fname: "Magician",
      id: [46986414, 89631139],
      konami_id: 4030,
      type: ["Spell Card", "Trap Card"],
      atk: "lt2500",
      def: "gte2000",
      level: "lte8",
      race: ["Spellcaster", "Warrior"],
      attribute: ["dark", "light"],
      link: 4,
      linkmarker: ["top", "bottom"],
      scale: 8,
      cardset: "Metal Raiders",
      archetype: "Blue-Eyes",
      banlist: "tcg",
      sort: "name",
      format: "master duel",
      misc: true,
      staple: true,
      has_effect: false,
      startdate: "2000-01-01",
      enddate: "2002-08-23",
      dateregion: "ocg",
      tcgplayer_data: true,
      num: 5,
      offset: 10,
    })
  } finally {
    globalThis.fetch = originalFetch
  }

  const searchParams = new URL(capturedUrls[0]).searchParams
  assertEquals(searchParams.get("keep"), "1")
  assertEquals(searchParams.get("language"), "de")
  assertEquals(searchParams.get("name"), "Baby Dragon|Time Wizard")
  assertEquals(searchParams.get("fname"), "Magician")
  assertEquals(searchParams.get("id"), "46986414,89631139")
  assertEquals(searchParams.get("konami_id"), "4030")
  assertEquals(searchParams.get("type"), "Spell Card,Trap Card")
  assertEquals(searchParams.get("atk"), "lt2500")
  assertEquals(searchParams.get("def"), "gte2000")
  assertEquals(searchParams.get("level"), "lte8")
  assertEquals(searchParams.get("race"), "Spellcaster,Warrior")
  assertEquals(searchParams.get("attribute"), "dark,light")
  assertEquals(searchParams.get("link"), "4")
  assertEquals(searchParams.get("linkmarker"), "top,bottom")
  assertEquals(searchParams.get("scale"), "8")
  assertEquals(searchParams.get("cardset"), "Metal Raiders")
  assertEquals(searchParams.get("archetype"), "Blue-Eyes")
  assertEquals(searchParams.get("banlist"), "tcg")
  assertEquals(searchParams.get("sort"), "name")
  assertEquals(searchParams.get("format"), "master duel")
  assertEquals(searchParams.get("misc"), "yes")
  assertEquals(searchParams.get("staple"), "yes")
  assertEquals(searchParams.get("has_effect"), "false")
  assertEquals(searchParams.get("startdate"), "2000-01-01")
  assertEquals(searchParams.get("enddate"), "2002-08-23")
  assertEquals(searchParams.get("dateregion"), "ocg")
  assertEquals(searchParams.get("tcgplayer_data"), "yes")
  assertEquals(searchParams.get("num"), "5")
  assertEquals(searchParams.get("offset"), "10")
})
