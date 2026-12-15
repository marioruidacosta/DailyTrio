import type { SupabaseClient } from '@supabase/supabase-js'
import { REQUEST_TIMEOUT_MS } from './functionClient'
import { GameError } from './play'
import type {
  BlockedPlayer, BoardRow, CodeMode, MyStats, Profile, ReportWhat, SessionState,
} from './types'

/** Server exception names (and sign-in failures) mapped 1:1, like `AccountError.kt`. */
export type AccountErrorCode =
  | 'NOT_SIGNED_IN' | 'INVALID_USERNAME' | 'USERNAME_BLOCKED' | 'USERNAME_TAKEN' | 'INVALID_AVATAR'
  | 'NO_PHOTO' | 'NO_PROFILE' | 'BAD_REQUEST' | 'EMAIL_TAKEN' | 'BAD_CODE' | 'NETWORK' | 'UNKNOWN'

export class AccountException extends Error {
  constructor(readonly error: AccountErrorCode, readonly cause?: unknown) {
    super(error)
    this.name = 'AccountException'
  }
}

export interface AccountApi {
  /** Anonymous sign-in when there is no session. */
  ensureSession(): Promise<void>
  accessToken(forceRefresh?: boolean): Promise<string>
  /** Subscribes to session changes (the current state arrives first); returns the unsubscribe function. */
  onSession(listener: (state: SessionState) => void): () => void
  /** `link`: an anonymous user gets the email on the same account; otherwise `sign_in`. */
  sendCode(email: string): Promise<CodeMode>
  verifyCode(email: string, code: string, mode: CodeMode): Promise<void>
  /** Then a fresh anonymous session. */
  signOut(): Promise<void>
  /** Null: signed in but no username yet. */
  myProfile(): Promise<Profile | null>
  claimUsername(name: string): Promise<Profile>
  /** Also removes the Storage photo file. */
  setAvatarBuiltin(id: number): Promise<Profile>
  uploadPhoto(jpeg: Blob): Promise<Profile>
  boardToday(limit?: number): Promise<BoardRow[]>
  boardAllTime(limit?: number): Promise<BoardRow[]>
  /** Null for anonymous players. */
  myStats(): Promise<MyStats | null>
  report(target: string, what: ReportWhat): Promise<void>
  block(target: string): Promise<void>
  unblock(target: string): Promise<void>
  myBlocks(): Promise<BlockedPlayer[]>
  /** Returns `photoRemoved`. */
  deleteAccount(): Promise<boolean>
}

const AVATARS = 'avatars'

const NAMES: Array<[string, AccountErrorCode]> = [
  ['not_signed_in', 'NOT_SIGNED_IN'],
  ['invalid_username', 'INVALID_USERNAME'],
  ['username_blocked', 'USERNAME_BLOCKED'],
  ['username_taken', 'USERNAME_TAKEN'],
  ['invalid_avatar', 'INVALID_AVATAR'],
  ['no_photo', 'NO_PHOTO'],
  ['no_profile', 'NO_PROFILE'],
  ['bad_request', 'BAD_REQUEST'],
]

interface ErrorLike { name?: string; message?: string; code?: string; details?: string; status?: number; statusCode?: string | number }

const asLike = (e: unknown): ErrorLike => (typeof e === 'object' && e !== null ? (e as ErrorLike) : {})

const errorText = (e: ErrorLike) => `${e.code ?? ''} ${e.message ?? ''} ${e.details ?? ''}`

function isEmailTaken(e: unknown): boolean {
  const like = asLike(e)
  const text = errorText(like)
  return like.code === 'email_exists' || text.includes('email_exists') || /already been registered/i.test(text)
}

/** What the browsers say when fetch itself fails (Chrome, Node, Firefox, Safari). */
const FETCH_FAILED = /failed to fetch|fetch failed|networkerror|network error|network connection|load failed/i

function isNetwork(e: unknown): boolean {
  const like = asLike(e)
  if (like.name === 'AuthRetryableFetchError' || like.name === 'FunctionsFetchError') return true
  // Only fetch's own TypeError: a TypeError from a bug in our code is not a network problem.
  if (e instanceof TypeError) return FETCH_FAILED.test(e.message)
  // Postgrest reports a failed fetch as an error with no code.
  return !like.code && FETCH_FAILED.test(like.message ?? '')
}

/** A `raise exception` from one of our SQL functions: Postgrest's P0001, or a Postgrest error with details. */
const isPostgrestRaise = (like: ErrorLike) => like.code === 'P0001' || typeof like.details === 'string'

function mapError(e: unknown): AccountException {
  if (e instanceof AccountException) return e
  const like = asLike(e)
  if (isNetwork(e)) return new AccountException('NETWORK', e)
  const text = errorText(like)
  const named = isPostgrestRaise(like) ? NAMES.find(([name]) => new RegExp(`\\b${name}\\b`).test(text)) : undefined
  if (named) return new AccountException(named[1], e)
  if (isEmailTaken(e)) return new AccountException('EMAIL_TAKEN', e)
  return new AccountException('UNKNOWN', e)
}

type Row = Record<string, unknown>

const num = (v: unknown): number => {
  if (typeof v !== 'number') throw new AccountException('UNKNOWN')
  return v
}
const str = (v: unknown): string => {
  if (typeof v !== 'string') throw new AccountException('UNKNOWN')
  return v
}
const optNum = (v: unknown): number | null => (typeof v === 'number' ? v : null)
const optStr = (v: unknown): string | null => (typeof v === 'string' ? v : null)

/** Rounds half up like Postgres `extract(epoch from photo_set_at)::bigint`, so the profile and board `?v=` agree. */
function epochSecondsRounded(timestamp: string | null): number | null {
  if (!timestamp) return null
  const ms = Date.parse(timestamp)
  return Number.isNaN(ms) ? null : Math.round(ms / 1000)
}

function toProfile(body: unknown): Profile {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new AccountException('UNKNOWN')
  const o = body as Row
  return {
    userId: str(o.user_id),
    username: str(o.username),
    avatarBuiltin: num(o.avatar_builtin),
    photoPath: optStr(o.photo_path),
    photoHidden: o.photo_hidden === true,
    usernameHidden: o.username_hidden === true,
    photoSetAt: epochSecondsRounded(optStr(o.photo_set_at)),
  }
}

function toBoardRow(body: unknown): BoardRow {
  const o = (body ?? {}) as Row
  if (typeof o.is_me !== 'boolean') throw new AccountException('UNKNOWN')
  return {
    rank: num(o.rank),
    userId: str(o.user_id),
    username: str(o.username),
    avatarBuiltin: num(o.avatar_builtin),
    photoUrl: optStr(o.photo_url),
    score: num(o.score),
    streak: num(o.streak),
    isMe: o.is_me,
  }
}

const rows = (body: unknown): unknown[] => (Array.isArray(body) ? body : [])

export function createAccount(client: SupabaseClient): AccountApi {
  const auth = client.auth

  /** One lock for every path that may sign in anonymously, so concurrent callers create one user. */
  let lock: Promise<unknown> = Promise.resolve()
  function withLock<T>(block: () => Promise<T>): Promise<T> {
    const run = lock.then(block, block)
    lock = run.catch(() => undefined)
    return run
  }

  const currentUser = async () => (await auth.getSession()).data.session?.user ?? null

  async function requireRealUserId(): Promise<string> {
    const user = await currentUser()
    if (!user || user.is_anonymous === true) throw new AccountException('NOT_SIGNED_IN')
    return user.id
  }

  const ensureSessionLocked = () =>
    withLock(async () => {
      const { data } = await auth.getSession()
      if (data.session) return
      const { error } = await auth.signInAnonymously()
      if (error) throw error
    })

  async function call<T>(block: () => Promise<T>): Promise<T> {
    try {
      return await block()
    } catch (e) {
      if (e instanceof GameError) throw e
      throw mapError(e)
    }
  }

  async function rpc(fn: string, params?: Record<string, unknown>): Promise<unknown> {
    return call(async () => {
      const { data, error } = await client.rpc(fn, params)
      if (error) throw error
      return data
    })
  }

  const photoObject = (uid: string) => `${uid}/avatar.jpg`

  async function board(fn: string, limit: number): Promise<BoardRow[]> {
    return rows(await rpc(fn, { p_limit: limit })).map(toBoardRow)
  }

  /** Ends the local session; offline, or with the account already gone, it is only cleared. */
  async function endSession(): Promise<void> {
    try {
      await auth.signOut({ scope: 'local' })
    } catch {
      // the local session is cleared by supabase-js either way
    }
  }

  async function postDelete(): Promise<{ status: number; body: unknown }> {
    // The same time limit as the play and admin calls: a hung request fails as NETWORK instead of spinning forever.
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
    let reply: Awaited<ReturnType<typeof client.functions.invoke>>
    try {
      reply = await client.functions.invoke('delete-account', { body: {}, signal: controller.signal })
    } finally {
      clearTimeout(timer)
    }
    const { data, error } = reply
    if (!error) return { status: 200, body: data }
    const like = asLike(error)
    if (like.name === 'FunctionsRelayError') {
      // The Supabase relay could not reach the function: keep its status for the report.
      throw new GameError('UNKNOWN', (error as { context?: Response }).context?.status ?? 0, 'relay_error')
    }
    if (like.name === 'FunctionsHttpError') {
      const response = (error as { context?: Response }).context
      let body: unknown = null
      try {
        body = await response?.json()
      } catch {
        // not JSON
      }
      return { status: response?.status ?? 0, body }
    }
    if (like.name === 'FunctionsFetchError') throw new GameError('NETWORK')
    throw new GameError('UNKNOWN', 0, null)
  }

  return {
    ensureSession: () => call(ensureSessionLocked),

    accessToken: (forceRefresh = false) =>
      call(async () => {
        await ensureSessionLocked()
        if (forceRefresh) {
          const { error } = await auth.refreshSession()
          if (error) throw error
        }
        const token = (await auth.getSession()).data.session?.access_token
        if (!token) throw new AccountException('NOT_SIGNED_IN')
        return token
      }),

    onSession(listener) {
      const toState = (user: { id: string; is_anonymous?: boolean; email?: string } | null | undefined): SessionState =>
        user ? { userId: user.id, isAnonymous: user.is_anonymous === true, email: user.email || null }
          : { userId: null, isAnonymous: false, email: null }
      const { data } = auth.onAuthStateChange((_event, session) => listener(toState(session?.user)))
      return () => data.subscription.unsubscribe()
    },

    sendCode: (email) =>
      call(async () => {
        const address = email.trim()
        if ((await currentUser())?.is_anonymous === true) {
          const { error } = await auth.updateUser({ email: address })
          if (!error) return 'link'
          if (!isEmailTaken(error)) throw error
        }
        const { error } = await auth.signInWithOtp({ email: address, options: { shouldCreateUser: true } })
        if (error) throw error
        return 'sign_in'
      }),

    verifyCode: (email, code, mode) =>
      call(async () => {
        const type = mode === 'link' ? 'email_change' : 'email'
        const { error } = await auth.verifyOtp({ email: email.trim(), token: code.trim(), type })
        if (!error) return
        // A wrong or expired code arrives as a 4xx auth error (403 otp_expired, 400/422 invalid).
        const status = asLike(error).status ?? 0
        if (status < 400 || status > 499 || status === 429) throw error
        throw new AccountException('BAD_CODE', error)
      }),

    async signOut() {
      await endSession()
      await call(ensureSessionLocked)
    },

    async myProfile() {
      try {
        let body = await rpc('my_profile')
        if (Array.isArray(body)) body = body[0]
        // A missing row comes back as null or as a row of nulls, depending on the server.
        if (typeof body !== 'object' || body === null || (body as Row).user_id == null) return null
        return toProfile(body)
      } catch (e) {
        if (e instanceof AccountException && e.error === 'NO_PROFILE') return null
        throw e
      }
    },

    async claimUsername(name) {
      return toProfile(await rpc('claim_username', { p_username: name }))
    },

    async setAvatarBuiltin(id) {
      const uid = await requireRealUserId()
      const profile = toProfile(await rpc('set_avatar_builtin', { p_id: id }))
      await call(async () => {
        const { error } = await client.storage.from(AVATARS).remove([photoObject(uid)])
        if (!error) return
        const like = asLike(error)
        const notFound = String(like.statusCode ?? like.status) === '404' || /not found/i.test(like.message ?? '')
        if (!notFound) throw error
      })
      return profile
    },

    async uploadPhoto(jpeg) {
      const uid = await requireRealUserId()
      await call(async () => {
        const { error } = await client.storage.from(AVATARS).upload(photoObject(uid), jpeg, {
          upsert: true,
          contentType: 'image/jpeg',
        })
        if (error) throw error
      })
      return toProfile(await rpc('set_avatar_photo'))
    },

    boardToday: (limit = 50) => board('board_today', limit),
    boardAllTime: (limit = 50) => board('board_all_time', limit),

    async myStats() {
      const user = await currentUser()
      if (!user || user.is_anonymous !== false) return null
      const row = rows(await rpc('my_stats'))[0] as Row | undefined
      if (!row) return null
      return {
        todayScore: optNum(row.today_score),
        total: num(row.total),
        currentStreak: num(row.current_streak),
        bestStreak: num(row.best_streak),
        todayRank: optNum(row.today_rank),
        allTimeRank: optNum(row.all_time_rank),
      }
    },

    async report(target, what) {
      await rpc('report_player', { p_target: target, p_what: what })
    },
    async block(target) {
      await rpc('block_player', { p_target: target })
    },
    async unblock(target) {
      await rpc('unblock_player', { p_target: target })
    },

    async myBlocks() {
      return rows(await rpc('my_blocks')).map((row) => {
        const o = row as Row
        return { userId: str(o.user_id), username: str(o.username) }
      })
    },

    async deleteAccount() {
      await call(ensureSessionLocked)
      let reply = await postDelete()
      if (reply.status === 401) {
        await call(async () => {
          const { error } = await auth.refreshSession()
          if (error) throw error
        })
        reply = await postDelete()
      }
      if (reply.status < 200 || reply.status > 299) {
        const code = optStr((reply.body as Row | null)?.error)
        if (reply.status === 401) throw new GameError('UNAUTHORIZED')
        if (reply.status === 503 && code === 'auth_unavailable') throw new GameError('AUTH_UNAVAILABLE')
        throw new GameError('UNKNOWN', reply.status, code)
      }
      const fields = reply.body as Row | null
      if (fields?.deleted !== true) throw new GameError('UNKNOWN', reply.status, 'bad_reply')
      const photoRemoved = fields.photoRemoved === true
      await endSession()
      // A fresh anonymous session is a courtesy; the account is already gone, so a failure here is not one.
      try {
        await call(ensureSessionLocked)
      } catch {
        // Offline: the next ensureSession() creates it.
      }
      return photoRemoved
    },
  }
}
