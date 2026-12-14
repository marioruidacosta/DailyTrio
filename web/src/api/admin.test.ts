import { describe, expect, it, vi } from 'vitest'
import { AdminError, createAdmin } from './admin'

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

function setup(handler: (n: number) => Response | Promise<Response>, tokens: boolean[] = []) {
  const calls: Array<{ url: string; init: RequestInit }> = []
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    return handler(calls.length)
  })
  const api = createAdmin(
    'https://x.supabase.co/',
    async (refresh) => {
      tokens.push(!!refresh)
      return refresh ? 'fresh' : 'old'
    },
    { publishableKey: 'sb_publishable_k', fetch: fetchMock as unknown as typeof fetch, timeoutMs: 50 },
  )
  return { api, calls }
}

const player = {
  user: 'u1', username: 'zed', photoUrl: '/storage/v1/object/public/avatars/u1/avatar.jpg?v=3',
  photoHidden: true, usernameHidden: false, reports: { photo: 2, username: 0 },
  lastReportAt: '2026-12-14T10:00:00Z', createdAt: '2026-12-01T00:00:00Z',
}

describe('admin client', () => {
  it('admin client sends the action and token', async () => {
    const { api, calls } = setup(() => reply(200, { admin: true }))
    expect(await api.whoami()).toBe(true)
    expect(calls[0].url).toBe('https://x.supabase.co/functions/v1/admin')
    expect(calls[0].init.method).toBe('POST')
    const headers = calls[0].init.headers as Record<string, string>
    expect(headers.apikey).toBe('sb_publishable_k')
    expect(headers.Authorization).toBe('Bearer old')
    expect(headers['Content-Type']).toBe('application/json')
    expect(calls[0].init.body).toBe('{"action":"whoami"}')
  })

  it('sends flagged, restore and remove with their fields', async () => {
    const { api, calls } = setup((n) => (n === 1 ? reply(200, { players: [player] }) : reply(200, { ok: true })))
    expect(await api.flagged()).toEqual([player])
    await api.restore('u1', 'photo')
    await api.remove('u1')
    expect(calls.map((c) => c.init.body)).toEqual([
      '{"action":"flagged"}',
      '{"action":"restore","user":"u1","what":"photo"}',
      '{"action":"remove","user":"u1"}',
    ])
  })

  it('retries once with a fresh token after a 401', async () => {
    const tokens: boolean[] = []
    const { api, calls } = setup((n) => (n === 1 ? reply(401, { error: 'not_signed_in' }) : reply(200, { admin: false })), tokens)
    expect(await api.whoami()).toBe(false)
    expect(tokens).toEqual([false, true])
    expect((calls[1].init.headers as Record<string, string>).Authorization).toBe('Bearer fresh')
  })

  it.each([
    [401, { error: 'not_signed_in' }, 'NOT_SIGNED_IN'],
    [403, { error: 'not_admin' }, 'NOT_ADMIN'],
    [400, { error: 'bad_request' }, 'BAD_REQUEST'],
    [404, { error: 'unknown_user' }, 'UNKNOWN_USER'],
    [503, { error: 'auth_unavailable' }, 'AUTH_UNAVAILABLE'],
    [500, { error: 'server_error' }, 'UNKNOWN'],
  ])('maps %i to %s', async (status, body, code) => {
    const { api } = setup(() => reply(status, body))
    await expect(api.remove('u1')).rejects.toMatchObject({ name: 'AdminError', code })
  })

  it('maps a dropped connection to NETWORK and a bad reply to UNKNOWN', async () => {
    const down = setup(() => Promise.reject(new TypeError('fail')))
    await expect(down.api.whoami()).rejects.toEqual(new AdminError('NETWORK'))
    const bad = setup(() => reply(200, { nope: 1 }))
    await expect(bad.api.flagged()).rejects.toMatchObject({ code: 'UNKNOWN' })
  })
})
