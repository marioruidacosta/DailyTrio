import type { Kind } from '../core/kinds'
import { parseActionResult, parseDay } from './types'
import type { ActionResult, DayView } from './types'

export type GameErrorCode =
  | 'INVALID_ITEM' | 'BAD_REQUEST' | 'NO_PUZZLE' | 'FUTURE_DAY' | 'FINISHED' | 'NOT_GENERATED'
  | 'UNAUTHORIZED' | 'AUTH_UNAVAILABLE' | 'CONFLICT' | 'NETWORK' | 'UNKNOWN'

/** Failure of a call to the backend functions, mapped from the HTTP status and `{"error": code}`. */
export class GameError extends Error {
  constructor(
    readonly code: GameErrorCode,
    /** Only for UNKNOWN: the HTTP status and the server's error code. */
    readonly status?: number,
    readonly serverCode?: string | null,
  ) {
    super(code)
    this.name = 'GameError'
  }
}

export interface PlayApi {
  today(): Promise<DayView>
  day(date: string): Promise<DayView>
  ruleTest(date: string, item: string): Promise<ActionResult>
  ruleClassify(date: string, answers: boolean[]): Promise<ActionResult>
  glyphSubmit(date: string, tokens: string[]): Promise<ActionResult>
  bridgeLink(date: string, from: string, to: string): Promise<ActionResult>
  bridgeSubmit(date: string, chain: string[]): Promise<ActionResult>
  firstLineGuess(date: string, book: string): Promise<ActionResult>
  shelfSubmit(date: string, order: string[]): Promise<ActionResult>
  hint(date: string, kind: Kind): Promise<ActionResult>
  giveUp(date: string, kind: Kind): Promise<ActionResult>
}

export interface PlayOptions {
  publishableKey: string
  fetch?: typeof fetch
  timeoutMs?: number
}

export const REQUEST_TIMEOUT_MS = 15_000

const BAD_REPLY = 'bad_reply'

function mapError(status: number, text: string): GameError {
  let code: string | null = null
  try {
    const body: unknown = JSON.parse(text)
    if (typeof body === 'object' && body !== null && typeof (body as { error?: unknown }).error === 'string') {
      code = (body as { error: string }).error
    }
  } catch {
    // not JSON: keep the status only
  }
  if (status === 400 && code === 'invalid_item') return new GameError('INVALID_ITEM')
  if (status === 400 && code === 'bad_request') return new GameError('BAD_REQUEST')
  if (status === 400 && code === 'no_puzzle') return new GameError('NO_PUZZLE')
  if (status === 400 && code === 'future_day') return new GameError('FUTURE_DAY')
  if (status === 400 && code === 'finished') return new GameError('FINISHED')
  if (status === 401) return new GameError('UNAUTHORIZED')
  if (status === 409) return new GameError('CONFLICT')
  if (status === 503 && code === 'not_generated') return new GameError('NOT_GENERATED')
  if (status === 503 && code === 'auth_unavailable') return new GameError('AUTH_UNAVAILABLE')
  return new GameError('UNKNOWN', status, code)
}

/** Calls the `play` Edge Function. `token(true)` must return a refreshed token; it is used once after a 401. */
export function createPlay(
  baseUrl: string,
  token: (forceRefresh?: boolean) => Promise<string>,
  options: PlayOptions,
): PlayApi {
  const url = baseUrl.replace(/\/+$/, '') + '/functions/v1/play'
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
      throw new GameError('NETWORK')
    } finally {
      clearTimeout(timer)
    }
  }

  async function request(action: string, fields: Record<string, unknown> = {}): Promise<string> {
    const body = JSON.stringify({ action, ...fields })
    let reply = await send(body, await token(false))
    if (reply.status === 401) reply = await send(body, await token(true))
    if (reply.status >= 200 && reply.status <= 299) return reply.text
    throw mapError(reply.status, reply.text)
  }

  function decoded<T>(text: string, status: number, decode: (json: unknown) => T): T {
    try {
      return decode(JSON.parse(text))
    } catch {
      throw new GameError('UNKNOWN', status, BAD_REPLY)
    }
  }

  const loadDay = async (action: string, fields?: Record<string, unknown>) =>
    decoded(await request(action, fields), 200, parseDay)
  const act = async (action: string, fields: Record<string, unknown>) =>
    decoded(await request(action, fields), 200, (json) => parseActionResult(json, action))

  return {
    today: () => loadDay('today'),
    day: (date) => loadDay('day', { date }),
    ruleTest: (date, item) => act('rule_test', { date, item }),
    ruleClassify: (date, answers) => act('rule_classify', { date, answers }),
    glyphSubmit: (date, tokens) => act('glyph_submit', { date, tokens }),
    bridgeLink: (date, from, to) => act('bridge_link', { date, from, to }),
    bridgeSubmit: (date, chain) => act('bridge_submit', { date, chain }),
    firstLineGuess: (date, book) => act('first_line_guess', { date, book }),
    shelfSubmit: (date, order) => act('shelf_submit', { date, order }),
    hint: (date, kind) => act('hint', { date, kind }),
    giveUp: (date, kind) => act('give_up', { date, kind }),
  }
}
