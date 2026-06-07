export function once<T, A extends unknown[]>(f: (...args: A) => T): (...args: A) => T {
  let result: T
  let hasResult = false

  return (...args) => {
    if (hasResult) {
      return result
    }

    result = f(...args)
    hasResult = true

    return result
  }
}
