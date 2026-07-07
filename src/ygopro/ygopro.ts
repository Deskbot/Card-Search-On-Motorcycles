import * as rt from "runtypes"

const DATA_URL = "https://db.ygoprodeck.com/api/v7/cardinfo.php" // ?language=English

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
      misc_info: rt.Array(miscInfoShape),
    }),
  ),
}

export const ygoProDataShapeRt: rt.Object<typeof ygoProDataShape> = rt.Object(ygoProDataShape)

export type YugiohCard = rt.Static<(typeof ygoProDataShape)["data"]>[number]
export type YugiohCardImage = YugiohCard["card_images"]
export type YugiohCardPrices = YugiohCard["card_prices"]

export type YgoProFetchOptions = {
  /**
   * override the default url for fetching cards from YgoPro
   */
  url?: string
}

export async function fetchYgoProCards(options: YgoProFetchOptions = {}): Promise<{ lastModified: Date, cards: YugiohCard[] }> {
  const response = await fetch(options.url ?? DATA_URL)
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

export function ygoProToCardInfos(json: unknown): YugiohCard[] {
  ygoProDataShapeRt.assert(json)

  const result: YugiohCard[] = []

  for (const item of json.data) {
    if (item.frameType !== "skill" && item.frameType !== "token") {
      result.push(item)
    }
  }

  return result
}

export async function fetchYgoProLastModified(): Promise<Date> {
  const response = await fetch(DATA_URL)
  return extractLastModified(response.headers)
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
