/**
 * A map from each key to a list of values.
 */
export class MultiMap<K, V> extends Map<K, V[]> {
  /**
   * Adds a value to the end of the key's list, starting the list if the key is new.
   */
  append(key: K, value: V): void {
    const list = this.get(key)
    if (list === undefined) {
      this.set(key, [value])
    } else {
      list.push(value)
    }
  }
}
