import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { AccountException, createAccount } from './account'
import { GameError } from './play'

interface Fake {
  rpcCalls: Array<{ fn: string; args?: Record<string, unknown> }>
  rpcReplies: Record<string, { data?: unknown; error?: unknown }>
  user: { id: string; is_anonymous: boolean; email?: string } | null
  signInAnonymously: ReturnType<typeof vi.fn>
  updateUser: ReturnType<typeof vi.fn>
  signInWithOtp: ReturnType<typeof vi.fn>
  verifyOtp: ReturnType<typeof vi.fn>
  signOut: ReturnType<typeof vi.fn>
  refreshSession: ReturnType<typeof vi.fn>
  upload: ReturnType<typeof vi.fn>
  remove: ReturnType<typeof vi.fn>
  invoke: ReturnType<typeof vi.fn>
  order: string[]
  client: SupabaseClient
}

function fake(user: Fake['user'] = { id: 'u1', is_anonymous: false, email: 'a@b.c' }): Fake {
  const f = { rpcCalls: [], rpcReplies: {}, user, order: [] } as unknown as Fake
  f.signInAnonymously = vi.fn(async () => {
    await new Promise((r) => setTimeout(r, 5))
    f.user = { id: 'anon', is_anonymous: true }
    return { data: {}, error: null }
  })
  f.updateUser = vi.fn(async () => ({ data: {}, error: null }))
  f.signInWithOtp = vi.fn(async () => ({ data: {}, error: null }))
  f.verifyOtp = vi.fn(async () => ({ data: {}, error: null }))
  f.signOut = vi.fn(async () => { f.user = null; return { error: null } })
  f.refreshSession = vi.fn(async () => ({ data: {}, error: null }))
  f.upload = vi.fn(async () => { f.order.push('upload'); return { data: {}, error: null } })
  f.remove = vi.fn(async () => ({ data: [], error: null }))
  f.invoke = vi.fn(async () => ({ data: { deleted: true, photoRemoved: true }, error: null }))
  f.client = {
    auth: {
      getSession: async () => ({ data: { session: f.user ? { user: f.user, access_token: 'tok' } : null }, error: null }),
      signInAnonymously: f.signInAnonymously,
      updateUser: f.updateUser,
      signInWithOtp: f.signInWithOtp,
      verifyOtp: f.verifyOtp,
      signOut: f.signOut,
      refreshSession: f.refreshSession,
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
    },
    rpc: async (fn: string, args?: Record<string, unknown>) => {
      f.rpcCalls.push({ fn, args })
      if (fn === 'set_avatar_photo') f.order.push('rpc')
      return f.rpcReplies[fn] ?? { data: null, error: null }
    },
    storage: { from: (bucket: string) => ({ upload: (p: string, b: Blob, o: unknown) => f.upload(bucket, p, b, o), remove: (paths: string[]) => f.remove(bucket, paths) }) },
    functions: { invoke: f.invoke },
  } as unknown as SupabaseClient
  return f
}

const profileRow = {
  user_id: 'u1', username: 'mario', avatar_builtin: 3, photo_path: null, photo_hidden: false, username_hidden: false, photo_set_at: null,
}

const failure = (message: string, extra: Record<string, unknown> = {}) => ({ error: { message, ...extra } })

describe('rpc calls', () => {
  it('calls claim_username with p_username', async () => {
    const f = fake()
    f.rpcReplies.claim_username = { data: profileRow }
    const p = await createAccount(f.client).claimUsername('mario')
    expect(f.rpcCalls).toEqual([{ fn: 'claim_username', args: { p_username: 'mario' } }])
    expect(p).toEqual({ userId: 'u1', username: 'mario', avatarBuiltin: 3, photoPath: null, photoHidden: false, usernameHidden: false, photoSetAt: null })
  })

  it('maps username_taken from the rpc error', async () => {
    const f = fake()
    f.rpcReplies.claim_username = failure('username_taken', { code: 'P0001' })
    await expect(createAccount(f.client).claimUsername('x')).rejects.toMatchObject({ error: 'USERNAME_TAKEN' })
  })

  it('maps every backend exception name', async () => {
    const names: Record<string, string> = {
      not_signed_in: 'NOT_SIGNED_IN', invalid_username: 'INVALID_USERNAME', username_blocked: 'USERNAME_BLOCKED',
      username_taken: 'USERNAME_TAKEN', invalid_avatar: 'INVALID_AVATAR', no_photo: 'NO_PHOTO',
      no_profile: 'NO_PROFILE', bad_request: 'BAD_REQUEST',
    }
    for (const [name, code] of Object.entries(names)) {
      const f = fake()
      f.rpcReplies.claim_username = failure(`${name}`, { code: 'P0001' })
      await expect(createAccount(f.client).claimUsername('x'), name).rejects.toMatchObject({ error: code })
    }
    const f = fake()
    f.rpcReplies.claim_username = failure('boom', { code: 'XX000' })
    await expect(createAccount(f.client).claimUsername('x')).rejects.toMatchObject({ error: 'UNKNOWN' })
  })

  it('a dropped connection is a network error', async () => {
    const f = fake()
    f.rpcReplies.my_blocks = failure('TypeError: Failed to fetch')
    await expect(createAccount(f.client).myBlocks()).rejects.toMatchObject({ error: 'NETWORK' })
  })

  it('no_profile means no profile yet, and so does a row of nulls or null', async () => {
    const f = fake()
    const account = createAccount(f.client)
    f.rpcReplies.my_profile = failure('no_profile', { code: 'P0001' })
    expect(await account.myProfile()).toBeNull()
    f.rpcReplies.my_profile = { data: { user_id: null, username: null } }
    expect(await account.myProfile()).toBeNull()
    f.rpcReplies.my_profile = { data: null }
    expect(await account.myProfile()).toBeNull()
  })

  it('photo version rounds a half second up like postgres', async () => {
    const f = fake()
    const account = createAccount(f.client)
    const at = async (ts: string) => {
      f.rpcReplies.my_profile = { data: { ...profileRow, photo_set_at: ts } }
      return (await account.myProfile())!.photoSetAt
    }
    expect(await at('2026-12-01T10:00:00.4999+00:00')).toBe(Date.parse('2026-12-01T10:00:00Z') / 1000)
    expect(await at('2026-12-01T10:00:00.500+00:00')).toBe(Date.parse('2026-12-01T10:00:01Z') / 1000)
    expect(await at('2026-12-01T10:00:00.999+00:00')).toBe(Date.parse('2026-12-01T10:00:01Z') / 1000)
  })

  it('board rows decode', async () => {
    const f = fake()
    f.rpcReplies.board_today = {
      data: [{ rank: 1, user_id: 'u9', username: 'ann', avatar_builtin: 2, photo_url: '/p?v=1', score: 480, streak: 4, is_me: true }],
    }
    const rows = await createAccount(f.client).boardToday()
    expect(f.rpcCalls[0]).toEqual({ fn: 'board_today', args: { p_limit: 50 } })
    expect(rows).toEqual([{ rank: 1, userId: 'u9', username: 'ann', avatarBuiltin: 2, photoUrl: '/p?v=1', score: 480, streak: 4, isMe: true }])
    await createAccount(f.client).boardAllTime(10)
    expect(f.rpcCalls[1]).toEqual({ fn: 'board_all_time', args: { p_limit: 10 } })
  })

  it('my stats is null for an anonymous player without a call', async () => {
    const f = fake({ id: 'a', is_anonymous: true })
    expect(await createAccount(f.client).myStats()).toBeNull()
    expect(f.rpcCalls).toEqual([])
  })

  it('my stats decodes for a real player', async () => {
    const f = fake()
    f.rpcReplies.my_stats = { data: [{ today_score: null, total: 900, current_streak: 3, best_streak: 7, today_rank: null, all_time_rank: 12 }] }
    expect(await createAccount(f.client).myStats()).toEqual({
      todayScore: null, total: 900, currentStreak: 3, bestStreak: 7, todayRank: null, allTimeRank: 12,
    })
  })

  it('report sends the wire name and blocks round trip', async () => {
    const f = fake()
    f.rpcReplies.my_blocks = { data: [{ user_id: 'u2', username: 'bob' }] }
    const account = createAccount(f.client)
    await account.report('u2', 'photo')
    await account.report('u2', 'username')
    await account.block('u2')
    await account.unblock('u2')
    expect(await account.myBlocks()).toEqual([{ userId: 'u2', username: 'bob' }])
    expect(f.rpcCalls.map((c) => [c.fn, c.args])).toEqual([
      ['report_player', { p_target: 'u2', p_what: 'photo' }],
      ['report_player', { p_target: 'u2', p_what: 'username' }],
      ['block_player', { p_target: 'u2' }],
      ['unblock_player', { p_target: 'u2' }],
      ['my_blocks', undefined],
    ])
  })
})

describe('avatars', () => {
  it('uploads to <uid>/avatar.jpg then calls set_avatar_photo', async () => {
    const f = fake()
    f.rpcReplies.set_avatar_photo = { data: { ...profileRow, photo_path: 'u1/avatar.jpg' } }
    const blob = new Blob(['x'], { type: 'image/jpeg' })
    const p = await createAccount(f.client).uploadPhoto(blob)
    expect(f.upload).toHaveBeenCalledWith('avatars', 'u1/avatar.jpg', blob, { upsert: true, contentType: 'image/jpeg' })
    expect(f.order).toEqual(['upload', 'rpc'])
    expect(p.photoPath).toBe('u1/avatar.jpg')
  })

  it('an anonymous player cannot upload', async () => {
    const f = fake({ id: 'a', is_anonymous: true })
    await expect(createAccount(f.client).uploadPhoto(new Blob(['x']))).rejects.toMatchObject({ error: 'NOT_SIGNED_IN' })
    expect(f.upload).not.toHaveBeenCalled()
  })

  it('switching to a built-in avatar removes the photo file', async () => {
    const f = fake()
    f.rpcReplies.set_avatar_builtin = { data: profileRow }
    await createAccount(f.client).setAvatarBuiltin(3)
    expect(f.rpcCalls[0]).toEqual({ fn: 'set_avatar_builtin', args: { p_id: 3 } })
    expect(f.remove).toHaveBeenCalledWith('avatars', ['u1/avatar.jpg'])
  })

  it('a missing photo file is ignored', async () => {
    const f = fake()
    f.rpcReplies.set_avatar_builtin = { data: profileRow }
    f.remove.mockResolvedValue({ data: null, error: { message: 'Object not found', statusCode: '404' } })
    await expect(createAccount(f.client).setAvatarBuiltin(3)).resolves.toMatchObject({ avatarBuiltin: 3 })
  })
})

describe('session and codes', () => {
  it('ensureSession signs in anonymously once for concurrent callers', async () => {
    const f = fake(null)
    const account = createAccount(f.client)
    await Promise.all([account.ensureSession(), account.ensureSession(), account.accessToken()])
    expect(f.signInAnonymously).toHaveBeenCalledTimes(1)
  })

  it('accessToken refreshes on request', async () => {
    const f = fake()
    expect(await createAccount(f.client).accessToken(true)).toBe('tok')
    expect(f.refreshSession).toHaveBeenCalledTimes(1)
  })

  it('an anonymous player gets the email on the same account', async () => {
    const f = fake({ id: 'a', is_anonymous: true })
    expect(await createAccount(f.client).sendCode(' me@x.io ')).toBe('link')
    expect(f.updateUser).toHaveBeenCalledWith({ email: 'me@x.io' })
    expect(f.signInWithOtp).not.toHaveBeenCalled()
  })

  it('falls back to plain sign-in when the email is taken', async () => {
    const f = fake({ id: 'a', is_anonymous: true })
    f.updateUser.mockResolvedValue({ data: {}, error: { message: 'x', code: 'email_exists', status: 422 } })
    expect(await createAccount(f.client).sendCode('me@x.io')).toBe('sign_in')
    expect(f.signInWithOtp).toHaveBeenCalledWith({ email: 'me@x.io', options: { shouldCreateUser: true } })
  })

  it('falls back on the older already registered message', async () => {
    const f = fake({ id: 'a', is_anonymous: true })
    f.updateUser.mockResolvedValue({ data: {}, error: { message: 'A user with this email address has already been registered', status: 422 } })
    expect(await createAccount(f.client).sendCode('me@x.io')).toBe('sign_in')
  })

  it('no session means plain sign-in', async () => {
    const f = fake(null)
    expect(await createAccount(f.client).sendCode('me@x.io')).toBe('sign_in')
    expect(f.updateUser).not.toHaveBeenCalled()
  })

  it('link mode verifies as email change, sign-in mode as email', async () => {
    const f = fake()
    const account = createAccount(f.client)
    await account.verifyCode(' me@x.io ', ' 123456 ', 'link')
    await account.verifyCode('me@x.io', '123456', 'sign_in')
    expect(f.verifyOtp).toHaveBeenNthCalledWith(1, { email: 'me@x.io', token: '123456', type: 'email_change' })
    expect(f.verifyOtp).toHaveBeenNthCalledWith(2, { email: 'me@x.io', token: '123456', type: 'email' })
  })

  it('a wrong code is BAD_CODE but a rate limit is not', async () => {
    const f = fake()
    const account = createAccount(f.client)
    f.verifyOtp.mockResolvedValue({ data: {}, error: { message: 'Token has expired', code: 'otp_expired', status: 403 } })
    await expect(account.verifyCode('a@b.c', '1', 'sign_in')).rejects.toMatchObject({ error: 'BAD_CODE' })
    f.verifyOtp.mockResolvedValue({ data: {}, error: { message: 'slow down', code: 'over_request_rate_limit', status: 429 } })
    const e = await account.verifyCode('a@b.c', '1', 'sign_in').then(() => null, (x: unknown) => x)
    expect(e).toBeInstanceOf(AccountException)
    expect(e).toMatchObject({ error: 'UNKNOWN' })
  })

  it('signOut ends the session then signs in anonymously', async () => {
    const f = fake()
    await createAccount(f.client).signOut()
    expect(f.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(f.signInAnonymously).toHaveBeenCalledTimes(1)
  })
})

describe('deleteAccount', () => {
  const httpError = (status: number, body: unknown) => ({
    data: null,
    error: { name: 'FunctionsHttpError', context: new Response(JSON.stringify(body), { status }) },
  })

  it('invokes delete-account, then signs out and starts a fresh anonymous session', async () => {
    const f = fake()
    expect(await createAccount(f.client).deleteAccount()).toBe(true)
    expect(f.invoke).toHaveBeenCalledWith('delete-account', { body: {}, signal: expect.any(AbortSignal) })
    expect(f.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(f.signInAnonymously).toHaveBeenCalledTimes(1)
  })

  it('without photoRemoved it still ends the session', async () => {
    const f = fake()
    f.invoke.mockResolvedValue({ data: { deleted: true }, error: null })
    expect(await createAccount(f.client).deleteAccount()).toBe(false)
    expect(f.signOut).toHaveBeenCalled()
  })

  it('failure maps to GameError', async () => {
    const f = fake()
    f.invoke.mockResolvedValue(httpError(503, { error: 'auth_unavailable' }))
    await expect(createAccount(f.client).deleteAccount()).rejects.toMatchObject({ code: 'AUTH_UNAVAILABLE' })
    f.invoke.mockResolvedValue(httpError(500, { error: 'boom' }))
    const e = await createAccount(f.client).deleteAccount().then(() => null, (x: unknown) => x)
    expect(e).toBeInstanceOf(GameError)
    expect(e).toMatchObject({ code: 'UNKNOWN', status: 500, serverCode: 'boom' })
    expect(f.signOut).not.toHaveBeenCalled()
  })

  it('retries once with a refreshed token after a 401', async () => {
    const f = fake()
    f.invoke.mockResolvedValueOnce(httpError(401, {})).mockResolvedValueOnce({ data: { deleted: true, photoRemoved: false }, error: null })
    expect(await createAccount(f.client).deleteAccount()).toBe(false)
    expect(f.refreshSession).toHaveBeenCalledTimes(1)
    expect(f.invoke).toHaveBeenCalledTimes(2)
  })

  it('a dropped connection is a GameError NETWORK', async () => {
    const f = fake()
    f.invoke.mockResolvedValue({ data: null, error: { name: 'FunctionsFetchError' } })
    await expect(createAccount(f.client).deleteAccount()).rejects.toMatchObject({ code: 'NETWORK' })
  })
})

describe('error mapping', () => {
  it('a TypeError from a bug is not a network error', async () => {
    const f = fake()
    f.client.rpc = (async () => {
      throw new TypeError("Cannot read properties of undefined (reading 'x')")
    }) as unknown as SupabaseClient['rpc']
    await expect(createAccount(f.client).myBlocks()).rejects.toMatchObject({ error: 'UNKNOWN' })
  })

  it("fetch's own TypeError is a network error", async () => {
    const f = fake()
    f.client.rpc = (async () => {
      throw new TypeError('Load failed')
    }) as unknown as SupabaseClient['rpc']
    await expect(createAccount(f.client).myBlocks()).rejects.toMatchObject({ error: 'NETWORK' })
  })

  it('backend names count only in a Postgrest raise', async () => {
    const f = fake()
    f.rpcReplies.claim_username = failure('bad_request from somewhere else', { code: '42501' })
    await expect(createAccount(f.client).claimUsername('x')).rejects.toMatchObject({ error: 'UNKNOWN' })
    f.rpcReplies.claim_username = failure('username_taken', { code: '23505', details: 'Key (username) exists' })
    await expect(createAccount(f.client).claimUsername('x')).rejects.toMatchObject({ error: 'USERNAME_TAKEN' })
  })
})

describe('deleteAccount limits', () => {
  it('gives up after the request time limit', async () => {
    vi.useFakeTimers()
    try {
      const f = fake()
      let seen: AbortSignal | undefined
      f.invoke.mockImplementation((_name: string, options: { signal: AbortSignal }) => {
        seen = options.signal
        return new Promise((resolve) => {
          options.signal.addEventListener('abort', () => resolve({ data: null, error: { name: 'FunctionsFetchError' } }))
        })
      })
      const result = createAccount(f.client).deleteAccount().then(() => null, (e: unknown) => e)
      await vi.advanceTimersByTimeAsync(15_000)
      expect(seen?.aborted).toBe(true)
      expect(await result).toMatchObject({ code: 'NETWORK' })
    } finally {
      vi.useRealTimers()
    }
  })

  it('a relay error keeps its status', async () => {
    const f = fake()
    f.invoke.mockResolvedValue({ data: null, error: { name: 'FunctionsRelayError', context: new Response('', { status: 502 }) } })
    await expect(createAccount(f.client).deleteAccount()).rejects.toMatchObject({ code: 'UNKNOWN', status: 502, serverCode: 'relay_error' })
  })
})
