import { describe, expect, it } from 'vitest'
import { AccountException } from '../api/account'
import { GameError } from '../api/play'
import { accountMessage } from './accountMessage'

describe('accountMessage', () => {
  it('passes the sign-in outage copy through', () => {
    expect(accountMessage(new GameError('AUTH_UNAVAILABLE'))).toBe('Could not sign you in right now. Try again in a moment.')
  })

  it('passes network and session copy through, and hides the rest', () => {
    expect(accountMessage(new GameError('NETWORK'))).toBe('No connection. Check your network and try again.')
    expect(accountMessage(new GameError('UNAUTHORIZED'))).toBe('Your session expired. Try again.')
    expect(accountMessage(new GameError('CONFLICT'))).toBe('Something went wrong. Try again.')
    expect(accountMessage(new AccountException('USERNAME_TAKEN'))).toBe('That username is taken. Try another.')
  })
})
