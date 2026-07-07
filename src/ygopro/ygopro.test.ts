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
