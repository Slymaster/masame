import type { Game } from '../game'
import { hash64 } from '../joseki/sym'
import { protectedSource } from '../ogsSafety'

/** This is descriptive metadata, never an authorization to access a server or an
 * indication that play has ended. Never infer a site from players or comments. */
export const servers = {
  kgs: 'KGS', igs: 'Pandanet / IGS', dgs: 'Dragon Go Server', ogs: 'OGS', wbaduk: 'WBaduk', fox: 'FoxWQ',
} as const
export type Server = keyof typeof servers
export type Origin = Server | 'unknown'
export const origins: Origin[] = [...Object.keys(servers) as Server[], 'unknown']
export const validOrigin = (value: unknown): value is Origin =>
  typeof value === 'string' && (value === 'unknown' || Object.hasOwn(servers, value))

const hosts: Record<Server, string[]> = {
  kgs: ['gokgs.com', 'kgs.kiseido.com'],
  igs: ['pandanet-igs.com', 'pandanet.co.jp', 'igs.joyjoy.net', 'igs-panda.com'],
  dgs: ['dragongoserver.net'], ogs: ['online-go.com'], wbaduk: ['wbaduk.com'], fox: ['foxwq.com'],
}
const labels: [Server, RegExp][] = [
  ['kgs', /^(?:the )?kgs(?: go server)?$/i],
  ['igs', /^(?:igs|internet go server|pandanet(?: igs)?|igs pandanet)$/i],
  ['dgs', /^(?:dgs|dragon go server)$/i],
  ['ogs', /^(?:ogs|online[ -]go(?: server)?)$/i],
  ['wbaduk', /^wbaduk$/i],
  ['fox', /^(?:foxwq|fox go server|腾讯围棋|野狐围棋)$/i],
]

function site(raw: string): Server | undefined {
  const value = raw.trim().replace(/\s+/g, ' ')
  const named = labels.find(([, re]) => re.test(value))?.[0]
  if (named) return named
  // E.g. "The KGS Go Server at http://www.gokgs.com/" or "IGS: igs.joyjoy.net 6969".
  const parts = value.match(/^(.+?)(?: at |: +)(\S.*)$/i)
  const expected = parts ? labels.find(([, re]) => re.test(parts[1]))?.[0] : undefined
  if (parts && !expected) return
  const tail = (parts?.[2] ?? value).replace(/ (?:\d{1,5})$/, '')
  if (/\s/.test(tail)) return
  try {
    const url = new URL(/^https?:\/\//i.test(tail) ? tail : 'https://' + tail)
    if (url.username || url.password || !/^https?:$/.test(url.protocol)) return
    const host = url.hostname.toLowerCase().replace(/\.$/, '')
    const id = (Object.keys(hosts) as Server[]).find(s => hosts[s].some(h => host === h || host.endsWith('.' + h)))
    if (!expected || expected === id) return id
  } catch { /* Leave a free-form place unknown. */ }
}

export function originOf(g: Game): Origin {
  if (protectedSource(g) !== null) return 'unknown'
  const { PC = [], SO = [], AP = [] } = g.root.data
  const ids = new Set<Server>()
  for (const field of [...PC, ...SO]) {
    const id = site(field)
    if (id) ids.add(id)
  }
  // A generic editor such as CGoban can annotate games played anywhere.
  for (const program of AP) {
    const match = program.trim().match(/^(DGS|WBaduk|FoxWQ|Pandanet|OGS|KGS)(?::[\d.\w-]+)?$/i)
    const id = match && site(match[1])
    if (id) ids.add(id)
  }
  return ids.size === 1 ? [...ids][0] : 'unknown'
}

/** A candidate match is advisory only. Include setup, board size, colours and passes.
 * Traverse the real main line even when the user selected a variation before saving.
 * No comments, names, study markings, rank or dates enter the comparison. */
export function mainLineKey(g: Game) {
  if (protectedSource(g) !== null) return
  const parts: unknown[] = [g.info.size, g.boards[0].signMap, g.info.firstSign]
  let moves = 0
  for (let node = g.root.children[0]; node; node = node.children[0]) {
    if (node.stones?.length) parts.push(['setup', node.stones])
    if (node.move && !node.move.setup) {
      parts.push([node.move.sign, node.move.vertex])
      moves++
    }
  }
  return moves ? '1-' + hash64(JSON.stringify(parts)) : undefined
}

export function fileMetadata(g: Game): { fileServer?: Origin; fileLine?: string } {
  if (protectedSource(g) !== null) return {}
  const fileLine = mainLineKey(g)
  return { fileServer: originOf(g), ...fileLine && { fileLine } }
}
