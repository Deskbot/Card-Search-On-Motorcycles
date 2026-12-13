
/**
 * Generates character n-grams from the text, ignoring spaces.
 * Spaces are removed so that n-grams span word boundaries,
 * letting a query like "shadowmist" match a name like "Shadow Mist" (and vice versa).
 */
export function generateNgrams(text: string, n: number): string[] {
  const compact = text.replaceAll(" ", "")
  const ngrams: string[] = []
  for (let i = 0; i <= compact.length - n; i++) {
    ngrams.push(compact.slice(i, i + n))
  }
  return ngrams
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

/**
 * Normalise input and split into words, including hyphenated words as whole and separate words.
 * Multi-hyphen words also include sub-combinations (e.g. "a-b-c" adds "ab" and "bc").
 */
export function tokenise(text: string): string[] {
  const allWords = new Set<string>()

  // Add sub-combinations for multi-hyphen words
  for (const chunk of wordise(normalise(text))) {
    const parts = chunk.split("-").filter(Boolean)

    for (let i = 0; i < parts.length; i++) {
      for (let j = i; j < parts.length; j++) {
        allWords.add(parts.slice(i, j + 1).join(""))
      }
    }
  }

  return [...allWords]
}

/**
 * Normalise input and split into words. Hyphens are treated as word breaks.
 */
export function tokeniseOrdered(text: string): string[] {
  return wordiseSplitHyphens(normalise(text))
}

/**
 * Gets the initials of the words in the given text.
 * Treats hyphens as word breaks.
 */
export function initialise(text: string): string {
  return wordiseSplitHyphens(text)
    .map(word => normalise(word)[0])
    .join("")
}

/**
 * Splits a string into words by spaces
 */
export function wordise(text: string): string[] {
  return text.split(" ")
    .map(word => word.trim())
    .filter(Boolean)
}

/**
 * Splits a string into words counting spaces and hyphens as word breaks.
 */
function wordiseSplitHyphens(text: string): string[] {
  return text.split(/[ -]/g)
    .map(word => word.trim())
    .filter(Boolean)
}
