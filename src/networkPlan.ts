import type { NetEntry, NetState, Progress } from './katago'

/** KataGo can analyse with any active network. The opponent uses the separate human policy. */
export function preparation(entries: NetEntry[], nets: NetState) {
  const human = entries.find(e => e.name === nets.human), standard = entries.find(e => e.key === 'balanced')
  return [!nets.active ? standard : undefined, human].filter((e): e is NetEntry =>
    !!e && !nets.installed.some(i => i.name === e.name && i.complete))
}

export function modelStatus(e: NetEntry, nets: NetState | null, p?: Progress) {
  const files = nets?.installed.filter(i => i.name === e.name) ?? []
  const installed = files.some(i => i.complete)
  const verifying = p?.state === 'verifying'
  const busy = verifying || p?.state === 'downloading' || !!nets?.downloading?.includes(e.name)
  // A damaged final file and its new .part can coexist during repair. Count only resumable bytes.
  const part = files.find(i => i.partial && i.bytes <= e.bytes)?.bytes ?? 0
  const received = p?.state === 'downloading' || verifying ? Math.min(e.bytes, Math.max(0, p.received)) : part
  const percent = Math.floor(100 * received / Math.max(1, e.bytes))
  return { installed, repairing: !installed && files.some(i => !i.partial), verifying, busy, received, percent }
}

export function setupStatus(entries: NetEntry[], nets: NetState, progress: Record<string, Progress>, damaged: ReadonlySet<string> = new Set()) {
  const repair = entries.filter(e => (e.name === nets.active || e.name === nets.human) && damaged.has(e.name))
  const needed = [...new Set([...preparation(entries, nets), ...repair])]
  const analysis = nets.active ?? entries.find(e => e.key === 'balanced')?.name
  const ready = !!nets.active && !damaged.has(nets.active) && !damaged.has(nets.human) && nets.installed.some(i => i.name === nets.human && i.complete)
  const status = needed.map(e => modelStatus(e, nets, progress[e.name]))
  const bytes = needed.reduce((n, e) => n + e.bytes, 0)
  const saved = status.reduce((n, m) => n + m.received, 0)
  return { analysis, needed, ready, repair: repair.length > 0, busy: status.some(m => m.busy), remaining: bytes - saved, resume: saved > 0 }
}
