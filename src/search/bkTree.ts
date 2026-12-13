import { shuffle } from "../util/array.ts"
import { seededRandom } from "../util/random.ts"
import { SortedArray, sortedArray } from "../util/sorted-array.ts"
import { boundedLevenshtein, levenshtein } from "./levenshtein.ts"

export type BKTreeNode = {
  word: string

  /**
   * Children are sorted ascending by distance from the parent.
   */
  children: BKChildren

  /**
   * The highest distance from this node to any of its children.
   * Used to reduce the amount of checking while searching the tree.
   */
  maxChildDistance: number
}

export type BKChildren = SortedArray<[number, BKTreeNode]>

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
    for (const [_, childNode] of node.children) {
      max = Math.max(max, depth(childNode))
    }
    return max + 1
  }
  return depth(tree.root)
}

/**
 * Seed for shuffling words before they are inserted into a BK-tree.
 * The tree's shape, and so its search speed, depends on the insertion order. A fixed seed means the same words always
 * build the same tree, so performance measurements are comparable between runs and between branches.
 */
const BK_TREE_SHUFFLE_SEED = 1

export function buildBKTree(words: Set<string>, random = seededRandom(BK_TREE_SHUFFLE_SEED)): Readonly<BKTree> {
  const tree: BKTree = { root: null }
  if (words.size === 0) {
    return tree
  }

  // Sort fully (by length, then alphabetically) so the tree doesn't depend on the order the words were collected in.
  // Otherwise words of equal length keep their insertion order, and the seeded shuffle builds a different tree
  // whenever that order changes, e.g. when indexing adds extra words to cards.
  const wordsByLength = [...words].sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0))

  // find and remove the median word
  const rootIndex = Math.floor(wordsByLength.length / 2)
  const rootWord = wordsByLength.splice(rootIndex, 1)[0]

  // Shuffle so that the tree isn't built in length order, which would make it deep and slow to search.
  const shuffled = shuffle(wordsByLength, random)

  insertBKTree(tree, rootWord)

  for (const word of shuffled) {
    insertBKTree(tree, word)
  }

  console.debug(`[BKTree] Built with ${words.size} words, max depth: ${getMaxDepth(tree)}`)

  return tree
}

function newNode(word: string): BKTreeNode {
  return {
    word,
    children: newChildren(),
    maxChildDistance: 0
  }
}

/**
 * @returns Map sorted by distance from the parent node, closest first.
 */
function newChildren(): BKChildren {
  return sortedArray((edge1, edge2) => edge1[0] - edge2[0])
}

function insertBKTree(tree: BKTree, word: string): void {
  if (!tree.root) {
    tree.root = newNode(word)
    return
  }

  let node = tree.root
  while (true) {
    const distance = levenshtein(word, node.word)
    node.maxChildDistance = Math.max(node.maxChildDistance, distance)

    const child = node.children.array.find(([d]) => d === distance)
    if (child) {
      const [_, childNode] = child
      node = childNode
      continue
    }

    node.children.set([distance, newNode(word)])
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
    if (distToParent > maxDistToParent) {
      continue
    }

    // Iterate through children in order of distance from their parent ascending.
    // An indexed loop over the underlying array, without destructuring, because this runs for every node visited:
    // iterating the SortedArray and destructuring each tuple go through the iterator protocol, which allocates
    // iterator objects until the code is fully optimised, and the resulting garbage collection makes timings uneven.
    const children = node.children.array
    for (let i = 0; i < children.length; i++) {
      const child = children[i]
      const distToChild = child[0]
      const childNode = child[1]
      // skip any where the distance is too low
      if (distToChild >= distToParent - maxDistance) {

        // look at any that aren't too close or too far
        if (distToChild <= distToParent + maxDistance) {
          nodes.push(childNode)

        } else {
          // once we have found a child that is too far, no need to look at more children
          break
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
    for (const [distance, child] of node.children.array) {
      children[distance] = serializeNode(child)
    }
    return { word: node.word, maxChildDistance: node.maxChildDistance, children }
  }

  return { root: serializeNode(tree.root) }
}

export function deserializeBKTree(tree: SerializableBKTree): BKTree {
  function deserializeNode(nodeRecord: SerializableBKTreeNode): BKTreeNode {
    const children = newChildren()

    for (const [distanceKey, childRecord] of Object.entries(nodeRecord.children)) {
      const distance = Number(distanceKey)
      children.set([distance, deserializeNode(childRecord)])
    }
    return { word: nodeRecord.word, children, maxChildDistance: nodeRecord.maxChildDistance }
  }

  return { root: tree.root === null ? null : deserializeNode(tree.root) }
}
