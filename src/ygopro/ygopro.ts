import { ygoProDataShapeRt } from "./validation.ts"

const DEFAULT_DATA_URL = new URL("https://db.ygoprodeck.com/api/v7/cardinfo.php")

export interface YugiohCard {
  id: number
  name: string
  type: string
  humanReadableCardType: string
  frameType: string
  desc: string
  race: string
  typeline?: string[]
  atk?: number | null
  def?: number | null
  level?: number | null
  attribute?: string | null
  archetype?: string
  scale?: number
  pend_desc?: string
  monster_desc?: string
  linkval?: number
  linkmarkers?: string[]
  ygoprodeck_url: string
  card_images: YgoProCardImage[]
  card_prices: YgoProCardPrice[]
  card_sets?: YgoProCardSet[]
  banlist_info?: YgoProBanlistInfo
  misc_info?: YgoProMiscInfo[]
}

export interface YgoProCardImage {
  id: number
  image_url: string
  image_url_small: string
  image_url_cropped: string
}

export interface YgoProCardPrice {
  cardmarket_price: string
  tcgplayer_price: string
  ebay_price: string
  amazon_price: string
  coolstuffinc_price: string
}

export interface YgoProCardSet {
  set_name: string
  set_code: string
  set_rarity: string
  set_rarity_code: string
  set_price: string
}

export interface YgoProBanlistInfo {
  ban_tcg?: string
  ban_ocg?: string
  ban_goat?: string
}

export interface YgoProMiscInfo {
  beta_id?: number
  beta_name?: string
  views: number
  viewsweek: number
  upvotes: number
  downvotes: number
  formats: string[]
  treated_as?: string
  tcg_date?: string
  ocg_date?: string
  konami_id?: number
  md_rarity?: string
  has_effect: number
  staple?: string
  question_atk?: number
  question_def?: number
}

export interface YgoProData {
  data: YugiohCard[]
}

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

  for (const [key, value] of Object.entries(options)) {
    if (key === "url") {
      continue
    }

    const serialisedValue = serialiseQueryParam(key, value)

    if (serialisedValue === undefined) {
      url.searchParams.delete(key)
    } else {
      url.searchParams.set(key, String(serialisedValue))
    }
  }

  return url
}

function serialiseQueryParam(key: string, value: unknown) {
  if (key === "misc" || key === "staple" || key === "tcgplayer_data") {
    return value === true ? "yes" : undefined
  }
  if (key === "has_effect") {
    return String(value)
  }
  if (Array.isArray(value)) {
    return value.join(key === "name" ? "|" : ",")
  }

  return value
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
