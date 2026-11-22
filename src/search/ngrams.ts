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
