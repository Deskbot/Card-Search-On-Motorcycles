import * as rt from "runtypes"

const DATA_URL = "https://db.ygoprodeck.com/api/v7/cardinfo.php" // ?language=English

const ygoProDataShape = {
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

export type YugiohCard = rt.Static<(typeof ygoProDataShape)["data"]>[number]
export type YugiohCardImage = YugiohCard["card_images"]
export const ygoProDataShapeRt: rt.Object<typeof ygoProDataShape> = rt.Object(ygoProDataShape)

export async function fetchYgoProCards(): Promise<{ lastModified: Date, cards: YugiohCard[] }> {
  const response = await fetch(DATA_URL)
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