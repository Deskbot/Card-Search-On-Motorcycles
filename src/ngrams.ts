export function generateNgrams(text: string, n: number): string[] {
  const ngrams: string[] = []
  for (let i = 0; i <= text.length - n; i++) {
    ngrams.push(text.slice(i, i + n))
  }
  return ngrams
}
