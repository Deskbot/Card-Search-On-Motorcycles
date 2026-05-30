import * as rt from "runtypes";
import { SerializableCardInfo } from "./indexing.ts";
import { initialise, normalise, tokenise } from "./text.ts";

const DATA_URL = "https://db.ygoprodeck.com/api/v7/cardinfo.php"; // ?language=English

export type CardInfo = {
  name: string
  initials: string
  words: Set<string>
  /**
   * possibly different to the size of the set of words
   * because the words can include hyphenated and non-hyphenated versions of the same word
   */
  wordCount: number

  id: number
  norm: string
  type: string
  humanReadableCardType: string
  desc: string
  frameType: string
  card_images: CardImage[]
  ygoprodeck_url: string
}

export type CardImage = {
  id: number
  image_url: string
  image_url_small: string
  image_url_cropped: string
}

const YgoProDataShape = {
  data: rt.Array(
    rt.Object({
      name: rt.String,
      id: rt.Number,
      type: rt.String,
      humanReadableCardType: rt.String,
      desc: rt.String,
      frameType: rt.String,
      card_images: rt.Array(
        rt.Object({
          id: rt.Number,
          image_url: rt.String,
          image_url_small: rt.String,
          image_url_cropped: rt.String,
        })
      ),
      ygoprodeck_url: rt.String,
    })
  )
}

const YgoProDataShapeRt: rt.Object<typeof YgoProDataShape> = rt.Object(YgoProDataShape)

type YgoProCard = rt.Static<typeof YgoProDataShapeRt>["data"][number]

export async function fetchCardData(): Promise<SerializableCardInfo[]> {
  const response = await fetch(DATA_URL)
  if (!response.ok) {
    throw new Error(`Failed to download card data: ${response.status} ${response.statusText}`)
  }

  const json = await response.json()

  return ygoProToCardInfos(json)
}

export function ygoProToCardInfos(json: unknown): SerializableCardInfo[] {

  YgoProDataShapeRt.assert(json)

  const result: SerializableCardInfo[] = []

  for (const item of json.data) {
    if (item.frameType !== "skill") {
      result.push(ygoProCardToCardInfo(item))
    }
  }

  return result
}

export function ygoProCardToCardInfo(item: YgoProCard): SerializableCardInfo {
  const name = item.name.trim()
  const id = item.id

  // validate

  if (name.length === 0) {
    throw new Error(`Invalid card data: expected ${item.name} to be non-empty string.`)
  }

  if (!Number.isFinite(id)) {
    throw new Error(`Invalid card data: expected id to be a finite number.`)
  }

  // build card

  const norm = normalise(name)
  const initials = initialise(name)
  const wordCount = initials.length
  const words = tokenise(name)

  return {
    norm,
    initials,
    words,
    wordCount,

    id,
    name,
    type: item.type,
    humanReadableCardType: item.humanReadableCardType,
    desc: item.desc,
    frameType: item.frameType,
    card_images: item.card_images,
    ygoprodeck_url: item.ygoprodeck_url,
  }
}
