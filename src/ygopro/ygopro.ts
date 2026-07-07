import * as rt from "runtypes"

const DEFAULT_DATA_URL = new URL("https://db.ygoprodeck.com/api/v7/cardinfo.php")
const DELETE_QUERY_PARAM = Symbol("delete query param")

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
export type YgoProComparison = "lt" | "lte" | "gt" | "gte"
export type YgoProComparableNumber = number | `${YgoProComparison}${number}`
export type YgoProFormat =
  | "tcg"
  | "goat"
  | "ocg goat"
  | "speed duel"
  | "master duel"
  | "rush duel"
  | "duel links"
  | "genesys"
export type YgoProDateRegion = "tcg" | "ocg"
export type YgoProBanlist = "tcg" | "ocg" | "goat"
export type YgoProSort = "atk" | "def" | "name" | "type" | "level" | "id" | "new"
export type YgoProParamValue = string | number
export type YgoProMultiParamValue = YgoProParamValue | readonly YgoProParamValue[]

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
   * Filter by exact card name. Arrays are sent as pipe-separated names.
   */
  name?: string | readonly string[]

  /**
   * Filter by fuzzy card name.
   */
  fname?: string

  /**
   * Filter by card passcode. Arrays are sent as comma-separated IDs.
   */
  id?: number | string | readonly (number | string)[]

  /**
   * Filter by Konami card ID.
   */
  konami_id?: number | string

  /**
   * Filter by card type.
   */
  type?: YgoProMultiParamValue

  /**
   * Filter by ATK value. Supports lt/lte/gt/gte prefixes.
   */
  atk?: YgoProComparableNumber

  /**
   * Filter by DEF value. Supports lt/lte/gt/gte prefixes.
   */
  def?: YgoProComparableNumber

  /**
   * Filter by Level or Rank. Supports lt/lte/gt/gte prefixes.
   */
  level?: YgoProComparableNumber

  /**
   * Filter by monster race or Spell/Trap race.
   */
  race?: YgoProMultiParamValue

  /**
   * Filter by monster attribute.
   */
  attribute?: YgoProMultiParamValue

  /**
   * Filter by Link value.
   */
  link?: number | string

  /**
   * Filter by Link Marker value.
   */
  linkmarker?: YgoProMultiParamValue

  /**
   * Filter by Pendulum Scale value.
   */
  scale?: number | string

  /**
   * Filter by card set name.
   */
  cardset?: string

  /**
   * Filter by archetype name.
   */
  archetype?: string

  /**
   * Filter by banlist.
   */
  banlist?: YgoProBanlist

  /**
   * Sort the returned cards.
   */
  sort?: YgoProSort

  /**
   * Include YGOPRODeck misc info by sending ?misc=yes.
   */
  misc?: boolean

  /**
   * Filter cards by supported play format.
   */
  format?: YgoProFormat

  /**
   * Filter to cards released on or after this date in YYYY-mm-dd format.
   */
  startdate?: string

  /**
   * Filter to cards released on or before this date in YYYY-mm-dd format.
   */
  enddate?: string

  /**
   * Select the release date region used by startdate and enddate.
   */
  dateregion?: YgoProDateRegion

  /**
   * Replace internal card set data with TCGplayer card set data.
   */
  tcgplayer_data?: boolean

  /**
   * Filter to cards considered staples.
   */
  staple?: boolean

  /**
   * Filter by whether cards have actual effect text.
   */
  has_effect?: boolean

  /**
   * Limit the number of returned cards.
   */
  num?: number

  /**
   * Offset the returned cards for pagination.
   */
  offset?: number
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
  const queryParams = {
    language: options.language,
    name: serialiseMultiParam(options.name, "|"),
    fname: options.fname,
    id: serialiseMultiParam(options.id),
    konami_id: options.konami_id,
    type: serialiseMultiParam(options.type),
    atk: options.atk,
    def: options.def,
    level: options.level,
    race: serialiseMultiParam(options.race),
    attribute: serialiseMultiParam(options.attribute),
    link: options.link,
    linkmarker: serialiseMultiParam(options.linkmarker),
    scale: options.scale,
    cardset: options.cardset,
    archetype: options.archetype,
    banlist: options.banlist,
    sort: options.sort,
    format: options.format,
    has_effect: serialiseBooleanParam(options.has_effect),
    startdate: options.startdate,
    enddate: options.enddate,
    dateregion: options.dateregion,
    num: options.num,
    offset: options.offset,
  }

  const yesParam = {
    misc: serialiseYesParam(options.misc),
    staple: serialiseYesParam(options.staple),
    tcgplayer_data: serialiseYesParam(options.tcgplayer_data),
  }

  for (const [key, value] of Object.entries(queryParams)) {
    if (value !== undefined) {
      url.searchParams.set(key, String(value))
    }
  }

  for (const [key, value] of Object.entries(yesParam)) {
    if (value) {
      url.searchParams.set(key, "yes")
    } else {
      url.searchParams.delete(key)
    }
  }

  return url
}

function serialiseMultiParam(value: YgoProMultiParamValue | undefined, separator = ",") {
  return Array.isArray(value) ? value.join(separator) : value
}

function serialiseYesParam(value: boolean | undefined): boolean {
  return value === true
}

function serialiseBooleanParam(value: boolean | undefined) {
  return value === undefined ? undefined : String(value)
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
