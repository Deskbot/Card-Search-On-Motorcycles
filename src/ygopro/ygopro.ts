import * as rt from "runtypes"

const DEFAULT_DATA_URL = new URL("https://db.ygoprodeck.com/api/v7/cardinfo.php")

const nullableNumber = rt.Union(rt.Number, rt.Null)
const nullableString = rt.Union(rt.String, rt.Null)

const cardImageShape = rt.Object({
  id: rt.Number,
  image_url: rt.String,
  image_url_small: rt.String,
  image_url_cropped: rt.String,
})

const cardPriceShape = rt.Object({
  cardmarket_price: rt.String,
  tcgplayer_price: rt.String,
  ebay_price: rt.String,
  amazon_price: rt.String,
  coolstuffinc_price: rt.String,
})

const cardSetShape = rt.Object({
  set_name: rt.String,
  set_code: rt.String,
  set_rarity: rt.String,
  set_rarity_code: rt.String,
  set_price: rt.String,
})

const banlistInfoShape = rt.Object({
  ban_tcg: rt.String.optional(),
  ban_ocg: rt.String.optional(),
  ban_goat: rt.String.optional(),
})

const miscInfoShape = rt.Object({
  beta_id: rt.Number.optional(),
  beta_name: rt.String.optional(),
  views: rt.Number,
  viewsweek: rt.Number,
  upvotes: rt.Number,
  downvotes: rt.Number,
  formats: rt.Array(rt.String),
  treated_as: rt.String.optional(),
  tcg_date: rt.String.optional(),
  ocg_date: rt.String.optional(),
  konami_id: rt.Number.optional(),
  md_rarity: rt.String.optional(),
  has_effect: rt.Number,
  staple: rt.String.optional(),
  question_atk: rt.Number.optional(),
  question_def: rt.Number.optional(),
})

const ygoProDataShape = {
  data: rt.Array(
    rt.Object({
      id: rt.Number,
      name: rt.String,
      type: rt.String,
      humanReadableCardType: rt.String,
      frameType: rt.String,
      desc: rt.String,
      race: rt.String,
      typeline: rt.Array(rt.String).optional(),
      atk: nullableNumber.optional(),
      def: nullableNumber.optional(),
      level: nullableNumber.optional(),
      attribute: nullableString.optional(),
      archetype: rt.String.optional(),
      scale: rt.Number.optional(),
      pend_desc: rt.String.optional(),
      monster_desc: rt.String.optional(),
      linkval: rt.Number.optional(),
      linkmarkers: rt.Array(rt.String).optional(),
      ygoprodeck_url: rt.String,
      card_images: rt.Array(cardImageShape),
      card_prices: rt.Array(cardPriceShape),
      card_sets: rt.Array(cardSetShape).optional(),
      banlist_info: banlistInfoShape.optional(),
      misc_info: rt.Array(miscInfoShape).optional(),
    }),
  ),
}

export const ygoProDataShapeRt: rt.Object<typeof ygoProDataShape> = rt.Object(ygoProDataShape)

export type YugiohCard = rt.Static<(typeof ygoProDataShape)["data"]>[number]
export type YgoProCardImage = rt.Static<typeof cardImageShape>
export type YgoProCardPrice = rt.Static<typeof cardPriceShape>
export type YgoProCardSet = rt.Static<typeof cardSetShape>
export type YgoProBanlistInfo = rt.Static<typeof banlistInfoShape>
export type YgoProMiscInfo = rt.Static<typeof miscInfoShape>
export type YgoProData = rt.Static<typeof ygoProDataShapeRt>

export type YgoProLanguage = "fr" | "de" | "it" | "pt"
export type YgoProFetchOptions = {
  /**
   * Override the default base endpoint for fetching cards from YgoPro.
   */
  url?: string | URL

  /**
   * Fetch translated card data. Leave undefined for English.
   */
  language?: YgoProLanguage

  /**
   * Include YGOPRODeck misc info by sending ?misc=yes.
   */
  misc?: boolean
}

/**
 * Fetches YGOPRODeck card data and returns the searchable card records.
 */
export async function fetchYgoProCards(options: YgoProFetchOptions = {})
  : Promise<{ lastModified: Date, cards: YugiohCard[] }>
{
  const response = await fetch(buildYgoProDataUrl(options))
  if (!response.ok) {
    throw new Error(
      `Failed to download card data: ${response.status} ${response.statusText}`,
    )
  }

  const json = await response.json()

  return {
    lastModified: extractLastModified(response.headers),
    cards: ygoProToCardInfos(json),
  }
}

function ygoProToCardInfos(json: unknown): YugiohCard[] {
  ygoProDataShapeRt.assert(json)

  const result: YugiohCard[] = []

  for (const item of json.data) {
    if (item.frameType !== "skill" && item.frameType !== "token") {
      result.push(item)
    }
  }

  return result
}

/**
 * Fetches the endpoint metadata and returns its Last-Modified header date.
 */
export async function fetchYgoProLastModified(options: YgoProFetchOptions = {}): Promise<Date> {
  const response = await fetch(buildYgoProDataUrl(options), { method: "HEAD" })
  return extractLastModified(response.headers)
}

function buildYgoProDataUrl(options: YgoProFetchOptions): URL {
  const url = new URL(options.url ?? DEFAULT_DATA_URL)

  if (options.language !== undefined) {
    url.searchParams.set("language", options.language)
  }

  if (options.misc !== undefined) {
    if (options.misc) {
      url.searchParams.set("misc", "yes")
    } else {
      url.searchParams.delete("misc")
    }
  }

  return url
}

/**
 * @returns Last modified as a date or epoch if no last modified is given.
 */
function extractLastModified(headers: Headers) {
  const lastModifiedStr = headers.get("Last-Modified")

  if (lastModifiedStr === null) {
    return new Date(0)
  }

  return new Date(Date.parse(lastModifiedStr))
}
