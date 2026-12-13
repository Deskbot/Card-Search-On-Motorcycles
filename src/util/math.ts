export function median(numbers: number[]): number {
    numbers = numbers.toSorted((a, b) => a - b)

    if (numbers.length % 2 === 1) {
        return numbers[numbers.length / 2 - 0.5]
    }

    return (numbers[numbers.length / 2] + numbers[numbers.length / 2 - 1]) / 2
}

/**
 * The value below which the given percentage of the numbers fall, using the nearest-rank method:
 * the smallest number such that at least p% of the numbers are no greater than it.
 * @param p The percentile, from 0 (exclusive) to 100 (inclusive), e.g. 90 for the 90th percentile.
 */
export function percentile(numbers: number[], p: number): number {
    if (numbers.length === 0) {
        throw new Error("Cannot take a percentile of no numbers")
    }
    if (!(p > 0 && p <= 100)) {
        throw new Error(`Expected a percentile above 0 and up to 100, but it was ${p}`)
    }

    const sorted = numbers.toSorted((a, b) => a - b)
    const rank = Math.ceil((p / 100) * sorted.length)
    return sorted[rank - 1]
}
