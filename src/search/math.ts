export function median(numbers: number[]): number {
    numbers = numbers.toSorted((a, b) => a - b)

    if (numbers.length % 2 === 1) {
        return numbers[numbers.length / 2 - 0.5]
    }

    return (numbers[numbers.length / 2] + numbers[numbers.length / 2 - 1]) / 2
}
