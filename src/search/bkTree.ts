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

export type SerializableBKTree = {
  root: SerializableBKTreeNode | null
}

export type SerializableBKTreeNode = {
  word: string
  maxChildDistance: number
  children: Record<number, SerializableBKTreeNode>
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
      children: new Map(),
      maxChildDistance: 0,
    })
    break
  }
}

/**
 * @param tree The tree to search
 * @param input The text to search for similar words to
 * @param maxDistance The maximum edit distance from the input for a word to be returned
 * @returns Words in the tree that are within the maximum edit distance from the input, along with their edit distance
 */
export function searchBKTree(
  tree: Readonly<BKTree>,
  input: string,
  maxDistance: number,
): { word: string; distance: number }[] {
  const results: { word: string; distance: number }[] = []
  if (!tree.root) {
    return []
  }

  const nodes = [tree.root]
  while (nodes.length > 0) {
    const node = nodes.pop()!

    const maxDistToParent = maxDistance + node.maxChildDistance

    const distToParent = boundedLevenshtein(input, node.word, maxDistToParent)

    // If the distance to the parent is within the max distance, add it to the results
    if (distToParent <= maxDistance) {
      results.push({ word: node.word, distance: distToParent })
    }

    // Add any children that could be within the max distance to the list of nodes to check
    if (distToParent < maxDistToParent) {
      for (const [distToChild, childNode] of node.children) {
        if (
          distToChild + maxDistance >= distToParent &&
          distToChild - maxDistance <= distToParent
        ) {
          nodes.push(childNode)
        }
      }
    }
  }

  return results
}

export function serializeBKTree(tree: BKTree): SerializableBKTree {
  if (!tree.root) {
    return { root: null }
  }

  function serializeNode(node: BKTreeNode): SerializableBKTreeNode {
    const children: Record<number, SerializableBKTreeNode> = {}
    for (const [distance, child] of node.children.entries()) {
      children[distance] = serializeNode(child)
    }
    return { word: node.word, maxChildDistance: node.maxChildDistance, children }
  }

  return { root: serializeNode(tree.root) }
}

export function deserializeBKTree(tree: SerializableBKTree): BKTree {
  function deserializeNode(nodeRecord: SerializableBKTreeNode): BKTreeNode {
    const children = new Map<number, BKTreeNode>()

    for (const [distanceKey, childRecord] of Object.entries(nodeRecord.children)) {
      const distance = Number(distanceKey)
      children.set(distance, deserializeNode(childRecord))
    }
    return { word: nodeRecord.word, children, maxChildDistance: nodeRecord.maxChildDistance }
  }

  return { root: tree.root === null ? null : deserializeNode(tree.root) }
}
