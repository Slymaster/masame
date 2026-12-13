import { afterEach, describe, expect, it, vi } from 'vitest'
import { connect, disconnect, getStatus, me } from './ogs'

const connection = vi.hoisted(() => ({ pending: vi.fn(), opened: vi.fn(), session: vi.fn() }))
vi.mock('./katago', () => ({ call: connection.session, inTauri: () => true }))
vi.mock('@tauri-apps/api/app', () => ({ getVersion: async () => '1.0.0' }))
vi.mock('goban-engine', async () => {
  await connection.pending()
  return { GobanSocket: class { constructor() { connection.opened() } } }
})

afterEach(() => { disconnect(); vi.unstubAllGlobals(); vi.clearAllMocks() })

describe('deferred OGS startup', () => {
  it('leaves the transport unloaded and makes no HTTP request without a session', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    connection.session.mockRejectedValue({ code: 'ogs_login_required' })
    await expect(connect()).rejects.toMatchObject({ code: 'ogs_login_required' })
    expect(fetch).not.toHaveBeenCalled()
    expect(connection.pending).not.toHaveBeenCalled()
    expect(getStatus()).toBe('offline')
  })

  it('does not re-open a session abandoned while the socket module was loading', async () => {
    let resume!: () => void
    connection.pending.mockReturnValue(new Promise<void>(resolve => { resume = resolve }))
    connection.session.mockResolvedValue(null)
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ user: { id: 12, username: 'local' } }))))
    const attempt = connect()
    await vi.waitFor(() => expect(connection.pending).toHaveBeenCalledOnce())
    disconnect()
    resume()
    await expect(attempt).rejects.toMatchObject({ code: 'ogs_offline' })
    expect(connection.opened).not.toHaveBeenCalled()
    expect(getStatus()).toBe('offline')
    expect(me).toBeNull()
  })
})
