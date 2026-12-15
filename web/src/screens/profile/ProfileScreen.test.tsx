import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AccountException } from '../../api/account'
import type { AccountApi } from '../../api/account'
import type { MyStats, Profile, SessionState } from '../../api/types'
import { fakePlay } from '../../test-fakes'
import { Harness } from '../../test-harness'
import { ProfileRoutes } from './ProfileRoutes'

const OUT: SessionState = { userId: null, isAnonymous: false, email: null }
const ANON: SessionState = { userId: 'anon', isAnonymous: true, email: null }
const IN: SessionState = { userId: 'me', isAnonymous: false, email: 'me@example.com' }

const PROFILE: Profile = {
  userId: 'me', username: 'mario', avatarBuiltin: 3, photoPath: null, photoHidden: false, usernameHidden: false, photoSetAt: null,
}
const STATS: MyStats = { todayScore: 250, total: 1200, currentStreak: 4, bestStreak: 9, todayRank: 2, allTimeRank: null }

/** An account whose session can be moved by the test, and whose calls are spies. */
function makeAccount(start: SessionState, over: Record<string, unknown> = {}) {
  let current = start
  let listener: ((s: SessionState) => void) | undefined
  const set = (s: SessionState) => {
    current = s
    listener?.(s)
  }
  const account = {
    onSession: (l: (s: SessionState) => void) => {
      listener = l
      l(current)
      return () => {
        listener = undefined
      }
    },
    sendCode: vi.fn().mockResolvedValue('sign_in'),
    verifyCode: vi.fn().mockImplementation(async () => set(IN)),
    signOut: vi.fn().mockImplementation(async () => set(ANON)),
    myProfile: vi.fn().mockResolvedValue(PROFILE),
    myStats: vi.fn().mockResolvedValue(STATS),
    claimUsername: vi.fn().mockResolvedValue(PROFILE),
    setAvatarBuiltin: vi.fn().mockResolvedValue({ ...PROFILE, avatarBuiltin: 7 }),
    myBlocks: vi.fn().mockResolvedValue([]),
    unblock: vi.fn().mockResolvedValue(undefined),
    deleteAccount: vi.fn().mockImplementation(async () => {
      set(ANON)
      return false
    }),
    ...over,
  }
  return { account: account as unknown as AccountApi, spies: account, set }
}

function renderProfile(account: AccountApi, route = '/profile') {
  return render(
    <Harness play={fakePlay([])} account={account} route={route}>
      <Routes>
        <Route path="/profile/*" element={<ProfileRoutes />} />
      </Routes>
    </Harness>,
  )
}

async function startSignIn(email = 'Me@Example.com') {
  fireEvent.change(await screen.findByLabelText('Email'), { target: { value: email } })
  fireEvent.click(screen.getByRole('checkbox', { name: 'I accept the Terms' }))
  fireEvent.click(screen.getByRole('button', { name: 'Send code' }))
}

describe('ProfileScreen sign-in', () => {
  it('sign-in sends the code and accepts 6 to 10 digits', async () => {
    const { account, spies } = makeAccount(ANON)
    renderProfile(account)
    expect(screen.getByRole('button', { name: 'Send code' })).toBeDisabled()
    await startSignIn()
    await waitFor(() => expect(spies.sendCode).toHaveBeenCalledWith('me@example.com'))
    expect(await screen.findByText('We sent a code to Me@Example.com.')).toBeInTheDocument()

    const code = screen.getByLabelText('Code from the email')
    const verify = screen.getByRole('button', { name: 'Verify' })
    fireEvent.change(code, { target: { value: '12345' } })
    expect(verify).toBeDisabled()
    fireEvent.change(code, { target: { value: '123456' } })
    expect(verify).toBeEnabled()
    fireEvent.change(code, { target: { value: '1234567890' } })
    expect(verify).toBeEnabled()
    fireEvent.change(code, { target: { value: '12345678901' } })
    expect(code).toHaveValue('1234567890')
    fireEvent.change(code, { target: { value: '12a34 5678' } })
    expect(code).toHaveValue('12345678')

    fireEvent.click(verify)
    await waitFor(() => expect(spies.verifyCode).toHaveBeenCalledWith('me@example.com', '12345678', 'sign_in'))
    expect(await screen.findByRole('heading', { name: 'mario' })).toBeInTheDocument()
  })

  it('keeps the email and shows the reason when sending fails', async () => {
    const { account } = makeAccount(ANON, { sendCode: vi.fn().mockRejectedValue(new AccountException('NETWORK')) })
    renderProfile(account)
    await startSignIn('me@example.com')
    expect(await screen.findByText('No connection. Check your network and try again.')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveValue('me@example.com')
    expect(screen.getByRole('button', { name: 'Send code' })).toBeEnabled()
  })

  it('a wrong code keeps the typed code and says so', async () => {
    const { account } = makeAccount(ANON, { verifyCode: vi.fn().mockRejectedValue(new AccountException('BAD_CODE')) })
    renderProfile(account)
    await startSignIn('me@example.com')
    const code = await screen.findByLabelText('Code from the email')
    fireEvent.change(code, { target: { value: '123456' } })
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }))
    expect(await screen.findByText('That code is wrong or has expired. Try again or send a new one.')).toBeInTheDocument()
    expect(code).toHaveValue('123456')
  })

  it('can resend a code and change the email', async () => {
    const { account, spies } = makeAccount(ANON)
    renderProfile(account)
    await startSignIn('me@example.com')
    fireEvent.click(await screen.findByRole('button', { name: 'Send a new code' }))
    await waitFor(() => expect(spies.sendCode).toHaveBeenCalledTimes(2))
    fireEvent.click(screen.getByRole('button', { name: 'Change email' }))
    expect(screen.getByLabelText('Email')).toHaveValue('me@example.com')
    expect(screen.getByRole('button', { name: 'Send code' })).toBeInTheDocument()
  })

  it('links to the terms', async () => {
    renderProfile(makeAccount(ANON).account)
    expect(await screen.findByRole('link', { name: 'Read the Terms' })).toHaveAttribute(
      'href',
      'https://marioruidacosta.github.io/DailyTrio/terms.html',
    )
  })
})

describe('ProfileScreen username', () => {
  it('asks for a username when the profile has none', async () => {
    const { account, spies } = makeAccount(IN, { myProfile: vi.fn().mockResolvedValue(null) })
    renderProfile(account)
    const field = await screen.findByLabelText('Username')
    const save = screen.getByRole('button', { name: 'Save username' })
    fireEvent.change(field, { target: { value: 'a!' } })
    expect(save).toBeDisabled()
    fireEvent.change(field, { target: { value: 'mario_1' } })
    fireEvent.click(save)
    await waitFor(() => expect(spies.claimUsername).toHaveBeenCalledWith('mario_1'))
    expect(await screen.findByRole('heading', { name: 'mario' })).toBeInTheDocument()
  })

  it.each([
    ['USERNAME_TAKEN', 'That username is taken. Try another.'],
    ['USERNAME_BLOCKED', 'That username is not allowed. Try another.'],
    ['INVALID_USERNAME', 'Use 3 to 20 letters, digits or underscores.'],
  ] as const)('username errors show the server reason: %s', async (code, message) => {
    const { account } = makeAccount(IN, {
      myProfile: vi.fn().mockResolvedValue(null),
      claimUsername: vi.fn().mockRejectedValue(new AccountException(code)),
    })
    renderProfile(account)
    const field = await screen.findByLabelText('Username')
    fireEvent.change(field, { target: { value: 'mario' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save username' }))
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(field).toHaveValue('mario')
  })

  it('renames from the profile and can cancel', async () => {
    const { account, spies } = makeAccount(IN)
    renderProfile(account)
    fireEvent.click(await screen.findByRole('button', { name: 'Change username' }))
    const field = screen.getByLabelText('Username')
    expect(field).toHaveValue('mario')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('heading', { name: 'mario' })).toBeInTheDocument()
    expect(spies.claimUsername).not.toHaveBeenCalled()
  })
})

describe('ProfileScreen profile', () => {
  it('shows the profile with the stats', async () => {
    renderProfile(makeAccount(IN).account)
    expect(await screen.findByRole('heading', { name: 'mario' })).toBeInTheDocument()
    expect(screen.getByText('me@example.com')).toBeInTheDocument()
    expect(await screen.findByText('Today: 250 pts')).toBeInTheDocument()
    expect(screen.getByText('Total: 1200 pts')).toBeInTheDocument()
    expect(screen.getByText('Streak: 4 days (best 9)')).toBeInTheDocument()
    expect(screen.getByText('Rank today: 2')).toBeInTheDocument()
    expect(screen.getByText('Rank all time: —')).toBeInTheDocument()
  })

  it('offers a retry when the profile cannot load', async () => {
    const { account } = makeAccount(IN, { myProfile: vi.fn().mockRejectedValueOnce(new AccountException('NETWORK')).mockResolvedValue(PROFILE) })
    renderProfile(account)
    expect(await screen.findByText('No connection. Check your network and try again.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'mario' })).toBeInTheDocument()
  })

  it('picking avatar 7 calls set_avatar_builtin with 7', async () => {
    const { account, spies } = makeAccount(IN)
    renderProfile(account)
    fireEvent.click(await screen.findByRole('link', { name: 'Change avatar' }))
    const group = await screen.findByRole('radiogroup', { name: 'Choose an avatar' })
    expect(within(group).getAllByRole('radio')).toHaveLength(24)
    expect(within(group).getByRole('radio', { name: 'Avatar 3' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(within(group).getByRole('radio', { name: 'Avatar 7' }))
    await waitFor(() => expect(spies.setAvatarBuiltin).toHaveBeenCalledWith(7))
    expect(await screen.findByRole('heading', { name: 'mario' })).toBeInTheDocument()
  })

  it('the avatar grid is one Tab stop, moved with the arrow keys', async () => {
    renderProfile(makeAccount(IN).account, '/profile/avatar')
    const group = await screen.findByRole('radiogroup', { name: 'Choose an avatar' })
    const radio = (n: number) => within(group).getByRole('radio', { name: `Avatar ${n}` })
    await waitFor(() => expect(radio(3)).toHaveAttribute('aria-checked', 'true'))
    expect(radio(3)).toHaveAttribute('tabindex', '0')
    expect(radio(4)).toHaveAttribute('tabindex', '-1')
    radio(3).focus()
    fireEvent.keyDown(radio(3), { key: 'ArrowRight' })
    expect(radio(4)).toHaveFocus()
    fireEvent.keyDown(radio(4), { key: 'ArrowUp' })
    fireEvent.keyDown(radio(3), { key: 'ArrowLeft' })
    expect(radio(2)).toHaveFocus()
    fireEvent.keyDown(radio(2), { key: 'End' })
    expect(radio(24)).toHaveFocus()
    fireEvent.keyDown(radio(24), { key: 'ArrowRight' })
    expect(radio(1)).toHaveFocus()
  })

  it('Use a photo does nothing while an avatar change runs', async () => {
    const { account } = makeAccount(IN, { setAvatarBuiltin: vi.fn().mockReturnValue(new Promise(() => undefined)) })
    renderProfile(account, '/profile/avatar')
    const group = await screen.findByRole('radiogroup', { name: 'Choose an avatar' })
    fireEvent.click(within(group).getByRole('radio', { name: 'Avatar 7' }))
    const photo = screen.getByRole('link', { name: 'Use a photo' })
    await waitFor(() => expect(photo).toHaveAttribute('aria-disabled', 'true'))
    fireEvent.click(photo)
    expect(screen.getByRole('heading', { name: 'Choose an avatar' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Use a photo' })).not.toBeInTheDocument()
  })

  it('a failed avatar change stays on the picker and says why', async () => {
    const { account } = makeAccount(IN, { setAvatarBuiltin: vi.fn().mockRejectedValue(new AccountException('NETWORK')) })
    renderProfile(account, '/profile/avatar')
    fireEvent.click(await screen.findByRole('radio', { name: 'Avatar 7' }))
    expect(await screen.findByText('No connection. Check your network and try again.')).toBeInTheDocument()
    expect(screen.getByRole('radiogroup')).toBeInTheDocument()
  })

  it('lists blocked players and unblocks one', async () => {
    const { account, spies } = makeAccount(IN, {
      myBlocks: vi.fn().mockResolvedValue([{ userId: 'u9', username: 'zed' }]),
    })
    renderProfile(account, '/profile/blocked')
    expect(await screen.findByText('zed')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Unblock' }))
    await waitFor(() => expect(spies.unblock).toHaveBeenCalledWith('u9'))
    expect(await screen.findByText('You have not blocked anyone.')).toBeInTheDocument()
  })

  it('shows an empty blocked list', async () => {
    renderProfile(makeAccount(IN).account, '/profile/blocked')
    expect(await screen.findByText('You have not blocked anyone.')).toBeInTheDocument()
  })

  it('signs out to the sign-in form', async () => {
    const { account, spies } = makeAccount(IN)
    renderProfile(account)
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(spies.signOut).toHaveBeenCalled())
    expect(await screen.findByLabelText('Email')).toBeInTheDocument()
  })

  it('delete account asks to confirm', async () => {
    const { account, spies } = makeAccount(IN)
    renderProfile(account)
    fireEvent.click(await screen.findByRole('button', { name: 'Delete account' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete your account?' })
    expect(within(dialog).getByText('This removes your profile, scores and photo. It cannot be undone.')).toBeInTheDocument()
    expect(spies.deleteAccount).not.toHaveBeenCalled()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(spies.deleteAccount).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Delete account' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(spies.deleteAccount).toHaveBeenCalledTimes(1))
    expect(await screen.findByLabelText('Email')).toBeInTheDocument()
  })

  it('the delete dialog takes focus, closes on Escape and gives focus back', async () => {
    const { account, spies } = makeAccount(IN)
    renderProfile(account)
    const opener = await screen.findByRole('button', { name: 'Delete account' })
    opener.focus()
    fireEvent.click(opener)
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' })).toHaveFocus()
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
    expect(spies.deleteAccount).not.toHaveBeenCalled()
  })

  it('a failed delete keeps the profile and says why', async () => {
    const { account } = makeAccount(IN, { deleteAccount: vi.fn().mockRejectedValue(new AccountException('NETWORK')) })
    renderProfile(account)
    fireEvent.click(await screen.findByRole('button', { name: 'Delete account' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('No connection. Check your network and try again.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'mario' })).toBeInTheDocument()
  })

  it('signed out and anonymous players see sign-in, not the profile', async () => {
    renderProfile(makeAccount(OUT).account)
    expect(await screen.findByRole('heading', { name: 'Sign in to join the leaderboard' })).toBeInTheDocument()
  })
})
