export type SortedArray<T> = {
  readonly array: T[]
  get(key: T): T | undefined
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

  set(val: T): void {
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

    if (low === this.#array.length) {
      this.#array.push(val)
    } else {
      this.#array.splice(low, 0, val)
    }
  }

  get(key: T): T | undefined {
    let low = 0
    let high = this.#array.length

    while (low < high) {
      const mid = (low + high) >>> 1
      const item = this.#array[mid]
      const comparison = this.#comparator(key, item)
      if (comparison < 0) {
        high = mid
      } else if (comparison > 0) {
        low = mid + 1
      } else {
        return item
      }
    }

    return undefined
  }

  [Symbol.iterator](): IterableIterator<T> {
    return this.#array[Symbol.iterator]()
  }
}

export function sortedArray<T>(comparator: (a: T, b: T) => number): SortedArray<T> {
  return new SortedArrayImpl(comparator)
}
