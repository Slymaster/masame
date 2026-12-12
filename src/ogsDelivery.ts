// A send is not an acknowledgement. Keep one move per followed game in memory until
// the server echoes it or an authoritative snapshot settles it. Never queue a replay.
import type { Sign, Vertex } from './game'
import type { Followed } from './ogs'

export interface PendingMove { number: number; color: Sign; vertex: Vertex | null }
export type Receipt = 'confirmed' | 'unconfirmed'
const same = (a: Vertex | null, b: Vertex | null) => a === b || !!a && !!b && a[0] === b[0] && a[1] === b[1]

export function reconcile(s: Followed, pending: PendingMove): Receipt {
  const i = pending.number - 1 - s.offset
  // Free handicap stones are represented as setup, before the first regular move.
  if (i < 0) {
    const placed = s.offset - s.placing
    const index = s.game.info.setup.black.length - placed + pending.number - 1
    const v = s.game.info.setup.black[index]
    return pending.color === 1 && pending.number <= placed && v && same(v, pending.vertex) ? 'confirmed' : 'unconfirmed'
  }
  const m = s.game.moves[i]
  return m && m.sign === pending.color && same(m.vertex, pending.vertex) ? 'confirmed' : 'unconfirmed'
}

/** goban-engine 8.3.226 queues even a synchronous send failure until the next connection.
 * For irreversible game commands use its current wire directly, without a callback or retry.
 * Keep this adapter narrow and fail closed if the pinned library changes its transport. */
export function sendOnce(transport: unknown, command: string, data: object) {
  const wire = (transport as { socket?: WebSocket }).socket
  if (!wire || wire.readyState !== WebSocket.OPEN) throw Object.assign(new Error('ogs_offline'), { code: 'ogs_offline' })
  try { wire.send(JSON.stringify([command, data])) }
  catch { throw Object.assign(new Error('ogs_network'), { code: 'ogs_network' }) }
}
