import { REQUEST_TIMEOUT_MS } from './play'
import type { PlayOptions } from './play'

export type AdminErrorCode =
  | 'NOT_SIGNED_IN' | 'NOT_ADMIN' | 'BAD_REQUEST' | 'UNKNOWN_USER' | 'AUTH_UNAVAILABLE' | 'NETWORK' | 'UNKNOWN'

/** Failure of a call to the `admin` Edge Function, mapped from the HTTP status and `{"error": code}`. */
export class AdminError extends Error {
  constructor(
    readonly code: AdminErrorCode,
    readonly status?: number,
  ) {
    super(code)
    this.name = 'AdminError'
  }
}

/** One reported player, as the `admin` function lists them. `photoUrl` is relative to the project URL. */
export interface FlaggedPlayer {
  user: string
  username: string | null
  photoUrl: string | null
  photoHidden: boolean
  usernameHidden: boolean
  reports: { photo: number; username: number }
  lastReportAt: string | null
  createdAt: string
}

export type Hideable = 'photo' | 'username'

export interface AdminApi {
  whoami(): Promise<boolean>
  flagged(): Promise<FlaggedPlayer[]>
  restore(user: string, what: Hideable): Promise<void>
  remove(user: string): Promise<void>
}

function mapError(status: number, text: string): AdminError {
  let code: string | null = null
  try {
    const body: unknown = JSON.parse(text)
    if (typeof body === 'object' && body !== null && typeof (body as { error?: unknown }).error === 'string') {
      code = (body as { error: string }).error
    }
  } catch {
    // not JSON: keep the status only
  }
  if (status === 401) return new AdminError('NOT_SIGNED_IN', status)
  if (status === 403) return new AdminError('NOT_ADMIN', status)
  if (status === 400) return new AdminError('BAD_REQUEST', status)
  if (status === 404 && code === 'unknown_user') return new AdminError('UNKNOWN_USER', status)
  if (status === 503) return new AdminError('AUTH_UNAVAILABLE', status)
  return new AdminError('UNKNOWN', status)
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

function parsePlayer(json: unknown): FlaggedPlayer {
  if (!isRecord(json) || typeof json.user !== 'string' || typeof json.createdAt !== 'string' || !isRecord(json.reports)) {
    throw new Error('bad player')
  }
  const text = (v: unknown) => (typeof v === 'string' ? v : null)
  return {
    user: json.user,
    username: text(json.username),
    photoUrl: text(json.photoUrl),
    photoHidden: json.photoHidden === true,
    usernameHidden: json.usernameHidden === true,
    reports: { photo: Number(json.reports.photo) || 0, username: Number(json.reports.username) || 0 },
    lastReportAt: text(json.lastReportAt),
    createdAt: json.createdAt,
  }
}

/** Calls the `admin` Edge Function. `token(true)` must return a refreshed token; it is used once after a 401. */
export function createAdmin(
  baseUrl: string,
  token: (forceRefresh?: boolean) => Promise<string>,
  options: PlayOptions,
): AdminApi {
  const url = baseUrl.replace(/\/+$/, '') + '/functions/v1/admin'
  const doFetch = options.fetch ?? ((input, init) => fetch(input, init))
  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS

  async function send(body: string, bearer: string): Promise<{ status: number; text: string }> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const response = await doFetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: options.publishableKey,
          Authorization: `Bearer ${bearer}`,
        },
        body,
        signal: controller.signal,
      })
      return { status: response.status, text: await response.text() }
    } catch {
      throw new AdminError('NETWORK')
    } finally {
      clearTimeout(timer)
    }
  }

  async function request(action: string, fields: Record<string, unknown> = {}): Promise<unknown> {
    const body = JSON.stringify({ action, ...fields })
    let reply = await send(body, await token(false))
    if (reply.status === 401) reply = await send(body, await token(true))
    if (reply.status < 200 || reply.status > 299) throw mapError(reply.status, reply.text)
    try {
      return JSON.parse(reply.text)
    } catch {
      throw new AdminError('UNKNOWN', reply.status)
    }
  }

  const bad = (status = 200) => new AdminError('UNKNOWN', status)

  return {
    async whoami() {
      const json = await request('whoami')
      if (!isRecord(json) || typeof json.admin !== 'boolean') throw bad()
      return json.admin
    },
    async flagged() {
      const json = await request('flagged')
      if (!isRecord(json) || !Array.isArray(json.players)) throw bad()
      try {
        return json.players.map(parsePlayer)
      } catch {
        throw bad()
      }
    },
    async restore(user, what) {
      await request('restore', { user, what })
    },
    async remove(user) {
      await request('remove', { user })
    },
  }
}
