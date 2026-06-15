export type SortedArray<T> = {
  readonly array: T[]
  getIndex(val: T): number
  set(val: T): void
  [Symbol.iterator](): IterableIterator<T>
}

class SortedArrayImpl<T> implements SortedArray<T> {
  readonly #array: T[] = []
  #comparator: (a: T, b: T) => number

  constructor(comparator: (a: T, b: T) => number) {
    this.#comparator = comparator
  }

  get array(): T[] {
    return this.#array
  }

  getIndex(val: T) {
    let low = 0
    let high = this.#array.length

    while (low < high) {
      const mid = (low + high) >>> 1
      if (this.#comparator(val, this.#array[mid]) < 0) {
        high = mid
      } else {
        low = mid + 1
      }
    }

    return low
  }

  set(val: T): void {
    const index = this.getIndex(val)

    if (index === this.#array.length) {
      this.#array.push(val)
    } else {
      this.#array.splice(index, 0, val)
    }
  }

  [Symbol.iterator](): IterableIterator<T> {
    return this.#array[Symbol.iterator]()
  }
}

export function sortedArray<T>(comparator: (a: T, b: T) => number): SortedArray<T> {
  return new SortedArrayImpl(comparator)
}
