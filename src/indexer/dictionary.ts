import wordlist from "wordlist-english"
import { normalise } from "../search/text.ts"

/**
 * The SCOWL frequency levels to include, from most common upwards.
 * SCOWL grades English words by how common they are. Level 50 covers ordinary vocabulary (e.g. "tuna", "minefield")
 * without the rare and archaic words in the higher levels, which would cause spurious compound word splits.
 */
const DICTIONARY_LEVELS = [10, 20, 35, 40, 50]

/** The SCOWL word lists to combine. British and American spellings both appear in card names, e.g. "calibre". */
const DICTIONARY_LISTS = ["english", "english/american", "english/british"]

let dictionary: Set<string> | undefined

/**
 * Common English words, normalised the same way as card names (e.g. "don't" becomes "dont").
 * Loaded once, on first use. Used when building the index, to recognise ordinary words inside compound words.
 */
export function englishDictionary(): Set<string> {
  if (dictionary !== undefined) {
    return dictionary
  }

  const words = new Set<string>()
  for (const list of DICTIONARY_LISTS) {
    for (const level of DICTIONARY_LEVELS) {
      const key = `${list}/${level}`
      const levelWords: string[] | undefined = wordlist[key]
      if (levelWords === undefined) {
        throw new Error(`The English word list has no "${key}" list`)
      }
      for (const word of levelWords) {
        // Skip anything that isn't a single word once normalised, e.g. hyphenated entries such as "x-ray".
        const normalised = normalise(word)
        if (/^[a-z0-9]+$/.test(normalised)) {
          words.add(normalised)
        }
      }
    }
  }

  dictionary = words
  return dictionary
}
