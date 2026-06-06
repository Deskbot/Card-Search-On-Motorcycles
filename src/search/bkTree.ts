import { shuffle } from "../util/array.ts"
import { boundedLevenshtein, levenshtein } from "./text.ts"

export type BKTreeNode = {
  word: string
  children: Map<number, BKTreeNode>
  maxChildDistance: number
}

export type BKTree = {
  root: BKTreeNode | null
}

function getMaxDepth(tree: BKTree): number {
  if (!tree.root) return 0
  function depth(node: BKTreeNode): number {
    let max = 0
    for (const child of node.children.values()) {
      max = Math.max(max, depth(child))
    }
    return max + 1
  }
  return depth(tree.root)
}

export function buildBKTree(words: Set<string>): Readonly<BKTree> {
  const tree: BKTree = { root: null }
  if (words.size === 0) {
    return tree
  }

  const wordsByLength = [...words].sort((a, b) => a.length - b.length)

  // find and remove the median word
  const rootIndex = Math.floor(wordsByLength.length / 2)
  const rootWord = wordsByLength.splice(rootIndex, 1)[0]

  const shuffled = shuffle(wordsByLength)

  insertBKTree(tree, rootWord)

  for (const word of shuffled) {
    insertBKTree(tree, word)
  }

  console.debug(`[BKTree] Built with ${words.size} words, max depth: ${getMaxDepth(tree)}`)

  return tree
}

function insertBKTree(tree: BKTree, word: string): void {
  if (!tree.root) {
    tree.root = { word, children: new Map<number, BKTreeNode>(), maxChildDistance: 0 }
    return
  }

  let node = tree.root
  while (true) {
    const distance = levenshtein(word, node.word)
    node.maxChildDistance = Math.max(node.maxChildDistance, distance)

    const child = node.children.get(distance)
    if (child) {
      node = child
      continue
    }

    node.children.set(distance, {
      word,
      children: new Map<number, BKTreeNode>(),
      maxChildDistance: 0,
    })
    break
  }
}

export function searchBKTree(
  tree: Readonly<BKTree>,
  term: string,
  maxDistance: number,
): { word: string; distance: number }[] {
  const results: { word: string; distance: number }[] = []
  if (!tree.root) {
    return []
  }

  const nodes = [tree.root]
  while (nodes.length > 0) {
    const node = nodes.pop()!

    const levenshteinCutOff = maxDistance + node.maxChildDistance

    const distance = boundedLevenshtein(term, node.word, levenshteinCutOff)
    if (distance <= maxDistance) {
      results.push({ word: node.word, distance })
    }

    for (const [childDistance, childNode] of node.children) {
      if (
        childDistance >= distance - maxDistance &&
        childDistance <= distance + maxDistance
      ) {
        nodes.push(childNode)
      }
    }
  }

  return results
}
