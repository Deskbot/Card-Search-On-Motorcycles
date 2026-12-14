// Settings that change what a search finds.
// Changing a setting marked "index" also means building the index again: increase INDEX_FILE_VERSION.

/** How many cards a search returns, best first, unless the caller asks for a different number. */
export const DEFAULT_RESULTS_LIMIT = 8

/**
 * The most typos forgiven in a typed word: each missing, extra or wrong letter counts as one.
 * e.g. at 2, "magcian" still finds "Magician". Higher forgives worse spelling, but shows more unrelated cards
 * and searches more slowly. Words of one or two letters are only ever forgiven one typo.
 */
export const MAX_BK_DISTANCE = 2

/**
 * How many letters must be typed before they are also read as a card's initials, e.g. "rda" for "Red Dragon Archfiend".
 * Lower lets shorter initials work, but then ordinary short typing is answered with cards matched by initials first.
 */
export const MIN_INITIALS_LENGTH = 3

/**
 * The length of the letter runs used as a last resort, when nothing better fills the results: cards whose names share
 * the most runs of this many letters with what was typed, so that "nterpl" still finds "Interplanetary...".
 * Typing shorter than this finds nothing that way. Lower finds more, but less related, cards. (index)
 */
export const NGRAM_SIZE = 3

/**
 * Most extra cards that reading separate typed words as one word may add, e.g. "doom cal" for "Doomcaliber Knight".
 * Higher shows more cards found that way. Very short words, such as "a b", read as one word match thousands of cards,
 * so a high value also slows the search.
 */
export const MAX_NEW_GROUP_CARDS = 3

// Compound words
//
// Many card names join two words into one, such as "Doomcaliber" or "Linkuriboh". When the index is built, such a word
// is also recorded as its two parts, so that typing "caliber", or "kuriboh link", finds it.
// A word is only split into parts that are words used by the game or common English words. Common English words are
// never split, so typing "word" doesn't find "Password".

/**
 * The shortest either part may be when the two parts share no letters, as in "air" + "knight". (index)
 * Lower finds cards by shorter parts, but splits more words by accident. At 4, "air" no longer finds "Airknight".
 */
export const MIN_COMPOUND_PART_LENGTH = 3

/**
 * The shortest either part may be when the two parts share letters. (index)
 * Short words overlap by accident very often, so lower makes e.g. "nuts" find "Doom Donuts" ("don" + "nuts").
 */
export const MIN_COMPOUND_WITH_OVERLAP_PART_LENGTH = 4

/**
 * A stricter shortest length for a part that only the English dictionary knows, not the game. (index)
 * The dictionary is full of short words, so lower makes typing e.g. "ant" or "ion" find many unrelated cards.
 */
export const MIN_DICTIONARY_COMPOUND_PART_LENGTH = 4

/**
 * The most letters the two parts may share where they join, as "ojama" and "magic" share "ma" in "Ojamagic". (index)
 * Sharing is only tried for words that can't be split without it.
 * At 0, typing both words of such a name is much less likely to find it. Higher finds more accidental parts.
 */
export const MAX_COMPOUND_SHARED_LETTERS = 2

/**
 * Which English words count as words, grouped by how common they are: 10 holds the commonest, and 20, 35, 40, 50, 55,
 * 60 and 70 each add rarer ones. (index)
 * This decides which card name words stay whole, and which parts they may be split into. Adding rarer groups keeps more
 * names whole, but also accepts rarer words as parts. Removing them splits ordinary words, e.g. typing "bee" would find
 * "Honeybee".
 * These levels are defined by and used with @see import("wordlist-english")
 */
export const COMPOUND_DICTIONARY_LEVELS = [10, 20, 35, 40, 50]
