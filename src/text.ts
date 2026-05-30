
export function levenshtein(a: string, b: string): number {
  const matrix: number[][] = new Array(a.length + 1)
  for (let i = 0; i <= a.length; i++) {
    const arr = new Array(b.length + 1)
    arr[0] = i
    matrix[i] = arr
  }
  for (let j = 0; j <= b.length; j++) {
    matrix[0][j] = j
  }
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost,
      )
    }
  }
  return matrix[a.length][b.length]
}

export function boundedLevenshtein(a: string, b: string, maxDistance: number): number {
  const aLength = a.length
  const bLength = b.length
  const overMaxDistance = maxDistance + 1

  if (Math.abs(aLength - bLength) > maxDistance) {
    return overMaxDistance
  }

  const previous = new Array<number>(bLength + 1)
  const current = new Array<number>(bLength + 1)

  for (let j = 0; j <= bLength; j++) {
    previous[j] = j
  }

  for (let i = 1; i <= aLength; i++) {
    current[0] = i
    const start = Math.max(1, i - maxDistance)
    const end = Math.min(bLength, i + maxDistance)
    let rowMin = overMaxDistance

    for (let j = 1; j < start; j++) {
      current[j] = overMaxDistance
    }

    for (let j = start; j <= end; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      const deletion = previous[j] + 1
      const insertion = current[j - 1] + 1
      const substitution = previous[j - 1] + cost
      const value = Math.min(deletion, insertion, substitution)
      current[j] = value
      rowMin = Math.min(rowMin, value)
    }

    for (let j = end + 1; j <= bLength; j++) {
      current[j] = overMaxDistance
    }

    if (rowMin > maxDistance) {
      return overMaxDistance
    }

    for (let j = 0; j <= bLength; j++) {
      previous[j] = current[j]
    }
  }

  const distance = previous[bLength]
  return distance <= maxDistance ? distance : overMaxDistance
}

export function normalise(text: string): string {
  // Normalize text to a simple lowercase token space for comparison.
  return text
    .toLowerCase()
    .normalize("NFKD")
    // Decompose accents and then remove combining marks so characters like
    // ü become u instead of splitting into "u" and a separate combining mark.
    .replace(/\p{M}/gu, "")
    // allow names like P.U.N.K. to be searched as "punk"
    // allow names like D/D/D to be searched as "ddd"
    // don't treat apostrophes as a word break
    .replace(/[.'/]/g, "")
    // non-alphanumeric characters break words
    // don't treat hyphens as a word break, if we don't want hyphens, they need to be sanitised out of the input to this function
    .replace(/[^a-z0-9-]+/g, " ")
    .trim()
}

export function tokenise(text: string): string[] {
  const wordsSplitHyphens = wordise(normalise(text.replace(/-/g, " ")))
  const wordsCombineHyphens = wordise(normalise(text.replace(/-/g, "")))

  return [...new Set([...wordsSplitHyphens, ...wordsCombineHyphens])]
}

export function initialise(text: string): string {
  return wordiseSplitHyphens(text)
    .map(word => normalise(word)[0])
    .join("")
}

function wordise(text: string): string[] {
  return text.split(" ")
    .filter(Boolean)
    .map(word => word.trim())
}

function wordiseSplitHyphens(text: string): string[] {
  return text.split(/[ -]/g)
    .filter(Boolean)
    .map(word => word.trim())
}
