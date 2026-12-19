import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AccountException } from '../../api/account'
import { AdminError } from '../../api/admin'
import type { AdminApi, FlaggedPlayer } from '../../api/admin'
import type { AccountApi } from '../../api/account'
import type { SessionState } from '../../api/types'
import { fakeAdmin, fakePlay } from '../../test-fakes'
import { Harness } from '../../test-harness'
import { ProfileRoutes } from '../profile/ProfileRoutes'
import { AdminScreen } from './AdminScreen'

const ZED: FlaggedPlayer = {
  user: 'u1', username: 'zed', photoUrl: '/storage/v1/object/public/avatars/u1/avatar.jpg?v=3',
  photoHidden: true, usernameHidden: true, reports: { photo: 2, username: 1 },
  lastReportAt: '2026-12-14T10:30:00Z', createdAt: '2026-12-04T00:00:00Z',
}
const AMY: FlaggedPlayer = {
  user: 'u2', username: 'amy', photoUrl: null,
  photoHidden: false, usernameHidden: true, reports: { photo: 0, username: 3 },
  lastReportAt: '2026-12-13T08:00:00Z', createdAt: '2026-12-14T01:00:00Z',
}

function admin(players: FlaggedPlayer[], over: Partial<AdminApi> = {}) {
  const spies = {
    whoami: vi.fn().mockResolvedValue(true),
    flagged: vi.fn().mockResolvedValue(players),
    restore: vi.fn().mockResolvedValue(undefined),
    remove: vi.fn().mockResolvedValue(undefined),
    ...over,
  }
  return { api: spies as unknown as AdminApi, spies }
}

function renderAdmin(api: AdminApi) {
  return render(
    <Harness play={fakePlay([])} admin={api} route="/admin">
      <Routes>
        <Route path="/admin" element={<AdminScreen />} />
      </Routes>
    </Harness>,
  )
}

const row = (name: string) => screen.getByRole('listitem', { name })

describe('AdminScreen', () => {
  it('shows not allowed for a non-admin', async () => {
    const { api, spies } = admin([ZED], { whoami: vi.fn().mockResolvedValue(false) })
    renderAdmin(api)
    expect(await screen.findByText('You are not allowed to see this page.')).toBeInTheDocument()
    expect(spies.flagged).not.toHaveBeenCalled()
  })

  it('shows the same page when an action answers 403', async () => {
    const { api } = admin([ZED], { restore: vi.fn().mockRejectedValue(new AdminError('NOT_ADMIN', 403)) })
    renderAdmin(api)
    fireEvent.click(await screen.findByRole('button', { name: 'Restore photo of zed' }))
    expect(await screen.findByText('You are not allowed to see this page.')).toBeInTheDocument()
  })

  it('shows the same page when the list answers 403, without a retry', async () => {
    const { api } = admin([ZED], { flagged: vi.fn().mockRejectedValue(new AdminError('NOT_ADMIN', 403)) })
    renderAdmin(api)
    expect(await screen.findByText('You are not allowed to see this page.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
  })

  it('lists flagged players', async () => {
    const { api } = admin([ZED, AMY])
    renderAdmin(api)
    const zed = await screen.findByRole('listitem', { name: 'zed' })
    expect(within(zed).getByRole('img', { name: 'Photo of zed' })).toHaveAttribute(
      'src',
      `${(import.meta.env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '')}/storage/v1/object/public/avatars/u1/avatar.jpg?v=3`,
    )
    expect(within(zed).getByText('photo: 2 reports / username: 1 report')).toBeInTheDocument()
    expect(within(zed).getByText('Last report: Mon 14 Dec, 10:30 UTC')).toBeInTheDocument()
    expect(within(zed).getByText('Account age: 10 days')).toBeInTheDocument()
    const amy = row('amy')
    expect(within(amy).queryByRole('img')).not.toBeInTheDocument()
    expect(within(amy).getByText('photo: 0 reports / username: 3 reports')).toBeInTheDocument()
    expect(within(amy).getByText('Account age: less than a day')).toBeInTheDocument()
    // only what is hidden can be restored
    expect(within(amy).queryByRole('button', { name: /Restore photo/ })).not.toBeInTheDocument()
    expect(within(amy).getByRole('button', { name: 'Restore username of amy' })).toBeInTheDocument()
  })

  it('restore removes the row', async () => {
    const { api, spies } = admin([ZED, AMY])
    renderAdmin(api)
    await screen.findByRole('listitem', { name: 'amy' })
    fireEvent.click(screen.getByRole('button', { name: 'Restore username of amy' }))
    await waitFor(() => expect(spies.restore).toHaveBeenCalledWith('u2', 'username'))
    await waitFor(() => expect(screen.queryByRole('listitem', { name: 'amy' })).not.toBeInTheDocument())
    expect(row('zed')).toBeInTheDocument()
  })

  it('restoring one thing keeps the row until nothing hidden remains', async () => {
    const { api, spies } = admin([ZED])
    renderAdmin(api)
    fireEvent.click(await screen.findByRole('button', { name: 'Restore photo of zed' }))
    await waitFor(() => expect(spies.restore).toHaveBeenCalledWith('u1', 'photo'))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Restore photo of zed' })).not.toBeInTheDocument())
    expect(row('zed')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Restore username of zed' }))
    await waitFor(() => expect(spies.restore).toHaveBeenCalledWith('u1', 'username'))
    expect(await screen.findByText('Nothing to review.')).toBeInTheDocument()
  })

  it('remove asks to confirm and then removes the row', async () => {
    const { api, spies } = admin([ZED, AMY])
    renderAdmin(api)
    fireEvent.click(await screen.findByRole('button', { name: 'Remove account of zed' }))
    const dialog = screen.getByRole('dialog', { name: 'Remove this account?' })
    expect(within(dialog).getByText('This deletes the photo and the account and cannot be undone.')).toBeInTheDocument()
    expect(spies.remove).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(spies.remove).toHaveBeenCalledWith('u1'))
    await waitFor(() => expect(screen.queryByRole('listitem', { name: 'zed' })).not.toBeInTheDocument())
    expect(row('amy')).toBeInTheDocument()
  })

  it('cancel on the confirm sends nothing', async () => {
    const { api, spies } = admin([ZED])
    renderAdmin(api)
    fireEvent.click(await screen.findByRole('button', { name: 'Remove account of zed' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(spies.remove).not.toHaveBeenCalled()
    expect(row('zed')).toBeInTheDocument()
  })

  it('shows Nothing to review when the list is empty', async () => {
    renderAdmin(admin([]).api)
    expect(await screen.findByText('Nothing to review.')).toBeInTheDocument()
  })

  it('a failed action keeps the row and says why', async () => {
    const { api } = admin([ZED], { remove: vi.fn().mockRejectedValue(new AdminError('NETWORK')) })
    renderAdmin(api)
    fireEvent.click(await screen.findByRole('button', { name: 'Remove account of zed' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }))
    expect(await screen.findByText('No connection. Check your network and try again.')).toBeInTheDocument()
    expect(row('zed')).toBeInTheDocument()
  })

  it('ignores a second action while busy', async () => {
    let finish: () => void = () => undefined
    const restore = vi.fn().mockImplementation(() => new Promise<void>((resolve) => { finish = resolve }))
    const { api } = admin([ZED], { restore })
    renderAdmin(api)
    const photo = await screen.findByRole('button', { name: 'Restore photo of zed' })
    fireEvent.click(photo)
    fireEvent.click(photo)
    fireEvent.click(screen.getByRole('button', { name: 'Restore username of zed' }))
    expect(restore).toHaveBeenCalledTimes(1)
    finish()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Restore photo of zed' })).not.toBeInTheDocument())
  })

  it('the remove confirm is disabled while another call runs', async () => {
    let finish: () => void = () => undefined
    const restore = vi.fn().mockImplementation(() => new Promise<void>((resolve) => { finish = resolve }))
    const { api, spies } = admin([ZED], { restore })
    renderAdmin(api)
    fireEvent.click(await screen.findByRole('button', { name: 'Remove account of zed' }))
    fireEvent.click(screen.getByRole('button', { name: 'Restore photo of zed' }))
    const confirm = within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' })
    expect(confirm).toBeDisabled()
    fireEvent.click(confirm)
    expect(spies.remove).not.toHaveBeenCalled()
    finish()
    await waitFor(() => expect(confirm).toBeEnabled())
  })

  it('drops the row when the account is already gone', async () => {
    const { api } = admin([ZED, AMY], { remove: vi.fn().mockRejectedValue(new AdminError('UNKNOWN_USER', 404)) })
    renderAdmin(api)
    fireEvent.click(await screen.findByRole('button', { name: 'Remove account of zed' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }))
    expect(await screen.findByText('That account no longer exists.')).toBeInTheDocument()
    expect(screen.queryByRole('listitem', { name: 'zed' })).not.toBeInTheDocument()
    expect(row('amy')).toBeInTheDocument()
  })

  it('a token failure before the call says what happened', async () => {
    const { api } = admin([ZED], { restore: vi.fn().mockRejectedValue(new AccountException('NETWORK')) })
    renderAdmin(api)
    fireEvent.click(await screen.findByRole('button', { name: 'Restore photo of zed' }))
    expect(await screen.findByText('No connection. Check your network and try again.')).toBeInTheDocument()
  })

  it('a bad account date shows an unknown age instead of NaN days', async () => {
    renderAdmin(admin([{ ...ZED, createdAt: 'not a date' }]).api)
    expect(await screen.findByText('Account age: unknown')).toBeInTheDocument()
  })

  it('offers a retry when the list cannot load', async () => {
    const flagged = vi.fn().mockRejectedValueOnce(new AdminError('NETWORK')).mockResolvedValue([ZED])
    renderAdmin(admin([], { flagged }).api)
    expect(await screen.findByText('No connection. Check your network and try again.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('listitem', { name: 'zed' })).toBeInTheDocument()
  })
})

describe('Profile admin link', () => {
  const IN: SessionState = { userId: 'me', isAnonymous: false, email: 'me@example.com' }
  const account = {
    onSession: (l: (s: SessionState) => void) => {
      l(IN)
      return () => undefined
    },
    myProfile: vi.fn().mockResolvedValue({
      userId: 'me', username: 'mario', avatarBuiltin: 3, photoPath: null, photoHidden: false, usernameHidden: false, photoSetAt: null,
    }),
    myStats: vi.fn().mockResolvedValue(null),
  } as unknown as AccountApi

  const renderProfile = (api: AdminApi) =>
    render(
      <Harness play={fakePlay([])} account={account} admin={api} route="/profile">
        <Routes>
          <Route path="/profile/*" element={<ProfileRoutes />} />
        </Routes>
      </Harness>,
    )

  it('profile shows the Admin link only for an admin', async () => {
    const yes = renderProfile(admin([]).api)
    expect(await screen.findByRole('link', { name: 'Admin' })).toHaveAttribute('href', '/admin')
    yes.unmount()
    renderProfile(fakeAdmin())
    await screen.findByRole('heading', { name: 'mario' })
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument()
  })

  it('ignores a failed whoami', async () => {
    renderProfile(fakeAdmin({ whoami: () => Promise.reject(new AdminError('NETWORK')) }))
    await screen.findByRole('heading', { name: 'mario' })
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument()
  })
})
