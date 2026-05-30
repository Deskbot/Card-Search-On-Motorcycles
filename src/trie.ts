
export type TrieNode = {
  word?: string
  children: Record<string, TrieNode>
}

export type Trie = {
  root: TrieNode
}

export function buildTrie(words: Set<string>): Trie {
  const root: TrieNode = { children: {} }
  for (const word of words) {
    let node = root
    for (const char of word) {
      node = node.children[char] ??= { children: {} }
    }
    node.word = word
  }
  return { root }
}

/**
 * @param trie Trie to search
 * @param prefix Search term
 * @param targetResultQty Once we have this many results, don't look for longer matches.
 */
export function searchTrie(trie: Trie, prefix: string): string[] {
  let node = trie.root
  for (const char of prefix) {
    node = node.children[char]
    if (!node) {
      return []
    }
  }

  // breadth first search

  const results: string[] = []
  const stack: TrieNode[] = [node]
  while (stack.length > 0) {
    const current = stack.pop()!
    if (current.word) {
      results.push(current.word)
    }

    for (const child of Object.values(current.children)) {
      stack.push(child)
    }
  }
  return results
}
