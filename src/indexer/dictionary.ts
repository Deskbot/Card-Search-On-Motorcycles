import wordlist from "wordlist-english"
import { COMPOUND_DICTIONARY_LEVELS } from "../config.ts"
import { normalise } from "../search/text.ts"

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

  // Read level by level, as the package's combined lists (e.g. "english") include the rarest words too.
  const words = new Set<string>()

  // Go through the dictionaries and frequency levels we want
  for (const list of DICTIONARY_LISTS) {
    for (const level of COMPOUND_DICTIONARY_LEVELS) {
      const key = `${list}/${level}`

      const levelWords: string[] | undefined = wordlist[key]
      if (levelWords === undefined) {
        throw new Error(`The English word list has no "${key}" list`)
      }

      // add the words to the dictionary
      for (const word of levelWords) {
        // Skip anything that isn't a single word once normalised, e.g. hyphenated entries such as "x-ray".
        const normalised = normalise(word)
        if (/^\w+$/.test(normalised)) {
          words.add(normalised)
        }
      }
    }
  }

  dictionary = words
  return dictionary
}
