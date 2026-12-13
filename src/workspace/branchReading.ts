import { positionAfter, type Game, type GameNode, type Sign } from '../game'
import type { Pair } from './comparison'
import type { Fork } from './variations'

export type Frame = Pick<Game, 'board' | 'lastMove' | 'toPlay'> & {
  at: number; number: number; node: GameNode; captures: number
}
export type Reading = {
  depth: number; indices: Pair<number>; frames: Pair<Frame>; previous?: Reading
}

/** An SGF step can be a comment or a placement. Never make up a pass to keep
 * two lines the same length. Stop each one at its next choice or its end. */
export function nextFrame(reading: Reading, side: 0 | 1) {
  const children = reading.frames[side].node.children
  return !reading.depth ? children[reading.indices[side]] : children.length === 1 ? children[0] : undefined
}

export function advance(reading: Reading): Reading {
  const next = (side: 0 | 1) => {
    const prev = reading.frames[side], node = nextFrame(reading, side)
    if (!node) return prev
    const move = node.move!, board = node.board ?? positionAfter(prev.board, node)
    return {
      at: prev.at + 1, number: prev.number + (move.setup ? 0 : 1), node,
      lastMove: move.setup ? null : move, toPlay: -move.sign as Sign,
      board, captures: move.vertex ? board.getCaptures(move.sign) - prev.board.getCaptures(move.sign) : 0,
    }
  }
  const frames: Pair<Frame> = [next(0), next(1)]
  if (frames.every((frame, i) => frame === reading.frames[i])) return reading
  return { depth: reading.depth + 1, indices: reading.indices, frames, previous: reading }
}

/** A note follows only its own line. When the shorter line is already at its end,
 * go straight back to its previous position instead of paging through identical boards. */
export function stepReading(reading: Reading, direction: -1 | 1, distance: number, side: 0 | 1 | null) {
  let current = reading
  for (let i = 0; i < distance; i++) {
    if (side !== null) {
      if (direction === 1 && !nextFrame(current, side)) break
      while (current.previous && current.previous.frames[side] === current.frames[side]) current = current.previous
    }
    const next = direction === 1 ? advance(current) : current.previous
    if (!next || next === current) break
    current = next
  }
  return current
}

/** Keep the temporary positions local to the open reader. No board is
 * written to a node, no entire branch is expanded, no draft is touched. */
export function begin(fork: Fork, first: Sign, indices: Pair<number> = [0, fork.selected || 1]) {
  const { at, node, number } = fork, move = node.move
  const start: Frame = { at, node, number, board: node.board!, captures: 0,
    lastMove: move && !move.setup ? move : null, toPlay: move ? -move.sign as Sign : first }
  return advance({ indices, depth: 0, frames: [start, start] })
}

/** Keep the other side still and skip its index, even when siblings play the same move. */
export function rotate(indices: Pair<number>, count: number, side: 0 | 1, direction: -1 | 1) {
  const next: Pair<number> = [...indices]
  const step = (i: number) => (i + direction + count) % count
  let i = step(indices[side])
  if (i === indices[1 - side]) i = step(i)
  next[side] = i
  return next
}
