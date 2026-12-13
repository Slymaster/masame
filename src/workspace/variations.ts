import type { Game, GameNode } from '../game'

/** An SGF branch is identified by its child index, not its move (siblings
 * can play the same point, be passes or only carry setup instructions). */
export type Fork = { node: GameNode; at: number; number: number; selected: number }
export type Sample = { node: GameNode; at: number; number: number; gap: boolean }
export const BRANCHES = 4
const COLUMNS = 4

/** Show the fork at the current position, or the last one we crossed. If
 * we're still before the first fork, let the reader see the choices ahead. */
export function nearestFork(game: Game): Fork | null {
  const { nodes, cursor } = game
  let at = cursor
  while (at >= 0 && nodes[at].children.length < 2) at--
  if (at < 0) {
    at = cursor + 1
    while (at < nodes.length && nodes[at].children.length < 2) at++
    if (at === nodes.length) return null
  }
  const node = nodes[at]
  return { node, at, number: game.moveNumber(at), selected: node.children.indexOf(nodes[at + 1]) }
}

/** Never expand the whole tree or calculate other branches' boards to draw
 * the map. Stop at a nested fork. In a long branch keep the current position
 * in view, indicating skipped nodes by a broken connector. */
export function branchPreview(game: Game, fork: Fork, index: number): Sample[] {
  const samples: Sample[] = []
  let node: GameNode | undefined = fork.node.children[index]
  let at = fork.at + 1, number = fork.number
  while (node && samples.length < COLUMNS) {
    const gap = index === fork.selected && samples.length === COLUMNS - 2 && game.cursor > fork.at + COLUMNS
    if (gap) {
      at = game.cursor - 1
      node = game.nodes[at]
      number = game.moveNumber(at - 1)
    }
    if (!node.move?.setup) number++
    samples.push({ node, at, number, gap })
    if (node.children.length !== 1) break
    at++
    node = node.children[0]
  }
  return samples
}

/** Only navigate the supplied study copy. Staying on the current branch
 * must not reset a nested choice which is still ahead of the cursor. */
export function visitSample(game: Game, fork: Fork, index: number, target: Pick<Sample, 'node' | 'at'>) {
  if (game.nodes[fork.at] !== fork.node) return
  const siblings = fork.node.children
  const selected = siblings.indexOf(game.nodes[fork.at + 1])
  if (index !== selected && siblings[index] && selected >= 0) {
    game.goTo(fork.at + 1)
    game.switchVariation(index - selected)
  }
  if (game.nodes[target.at] === target.node) game.goTo(target.at)
}
