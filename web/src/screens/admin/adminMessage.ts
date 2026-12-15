import { AccountException } from '../../api/account'
import { AdminError } from '../../api/admin'
import { errorMessage, toGameError } from '../../app/errors'
import { GameError } from '../../api/play'

/** The sentence for a failed admin call. A 403 never gets here: the screen shows "not allowed" instead. */
export function adminMessage(e: unknown): string {
  if (e instanceof AdminError) {
    if (e.code === 'NETWORK') return errorMessage(new GameError('NETWORK'))
    if (e.code === 'NOT_SIGNED_IN') return errorMessage(new GameError('UNAUTHORIZED'))
    if (e.code === 'UNKNOWN_USER') return 'That account no longer exists.'
  }
  // The bearer token comes from the account client: offline, or a sign-in outage, before the call is even sent.
  if (e instanceof GameError || e instanceof AccountException) return errorMessage(toGameError(e))
  return errorMessage(new GameError('UNKNOWN'))
}
