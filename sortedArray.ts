export class SortedArray<T> {
  private items: T[];
  private compareFn: (a: T, b: T) => number;

  constructor(
    compareFn: (a: T, b: T) => number,
    initialArray: T[] = [],
  ) {
    this.compareFn = compareFn;
    this.items = initialArray.sort(compareFn);
  }

  insert(item: T): void {
    let left = 0;
    let right = this.items.length;

    // Binary search to find insertion position
    while (left < right) {
      const mid = Math.floor((left + right) / 2);
      if (this.compareFn(this.items[mid], item) < 0) {
        left = mid + 1;
      } else {
        right = mid;
      }
    }

    this.items.splice(left, 0, item);
  }

  toArray(): readonly T[] {
    return this.items;
  }
}
