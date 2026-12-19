import { AccountException } from '../api/account'
import { GameError } from '../api/play'
import { errorMessage } from './errors'

/** The sentence for a failed account call; the Android `account_error_*` and `error_*` copy. */
export function accountMessage(e: unknown): string {
  if (e instanceof AccountException) {
    switch (e.error) {
      case 'BAD_CODE':
        return 'That code is wrong or has expired. Try again or send a new one.'
      case 'USERNAME_TAKEN':
        return 'That username is taken. Try another.'
      case 'USERNAME_BLOCKED':
        return 'That username is not allowed. Try another.'
      case 'INVALID_USERNAME':
        return 'Use 3 to 20 letters, digits or underscores.'
      case 'EMAIL_TAKEN':
        return 'That email already belongs to another account.'
      case 'NETWORK':
        return errorMessage(new GameError('NETWORK'))
      case 'NOT_SIGNED_IN':
        return errorMessage(new GameError('UNAUTHORIZED'))
      default:
        return errorMessage(new GameError('UNKNOWN'))
    }
  }
  if (e instanceof GameError) {
    const passed = e.code === 'NETWORK' || e.code === 'UNAUTHORIZED' || e.code === 'AUTH_UNAVAILABLE'
    return passed ? errorMessage(e) : errorMessage(new GameError('UNKNOWN'))
  }
  return errorMessage(new GameError('UNKNOWN'))
}
