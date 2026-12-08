export const RESULTS_LIMIT = 8
export const MAX_BK_DISTANCE = 2
export const MIN_INITIALS_LENGTH = 3
export const NGRAM_SIZE = 3

/**
 * Most cards that joining query words into groups may add to the candidates, e.g. Doomcaliber Knight for "doom cal".
 * Short groups such as "ab" (from "a b") prefix-match thousands of words, and every card added must then be sorted.
 * Exact matches are tried first, then prefix, then fuzzy, so the closest matches take these places.
 */
export const MAX_NEW_GROUP_CARDS = 3
