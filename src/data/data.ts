import * as rt from "runtypes"
import { prepareSearchableCard, SearchableCard } from "./types.ts"

const DATA_URL = "https://db.ygoprodeck.com/api/v7/cardinfo.php" // ?language=English

export type YuGiOhCardInfo = SearchableCard & {
  type: string
  humanReadableCardType: string
  desc: string
  frameType: string
  card_images: CardImage[]
  ygoprodeck_url: string
}

export type CardInfo = YuGiOhCardInfo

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
        }),
      ),
      ygoprodeck_url: rt.String,
    }),
  ),
}

const YgoProDataShapeRt: rt.Object<typeof YgoProDataShape> = rt.Object(YgoProDataShape)

type YgoProCard = rt.Static<typeof YgoProDataShapeRt>["data"][number]

export async function fetchCardData(): Promise<YuGiOhCardInfo[]> {
  const response = await fetch(DATA_URL)
  if (!response.ok) {
    throw new Error(
      `Failed to download card data: ${response.status} ${response.statusText}`,
    )
  }

  const json = await response.json()

  return ygoProToCardInfos(json)
}

export function ygoProToCardInfos(json: unknown): YuGiOhCardInfo[] {
  YgoProDataShapeRt.assert(json)

  const result: YuGiOhCardInfo[] = []

  for (const item of json.data) {
    if (item.frameType !== "skill") {
      result.push(ygoProCardToCardInfo(item))
    }
  }

  return result
}

export function ygoProCardToCardInfo(item: YgoProCard): YuGiOhCardInfo {
  return prepareSearchableCard({
    id: item.id,
    name: item.name,
    type: item.type,
    humanReadableCardType: item.humanReadableCardType,
    desc: item.desc,
    frameType: item.frameType,
    card_images: item.card_images,
    ygoprodeck_url: item.ygoprodeck_url,
  })
}
