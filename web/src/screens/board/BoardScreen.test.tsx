import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AccountApi } from '../../api/account'
import type { BoardRow, SessionState } from '../../api/types'
import { fakePlay } from '../../test-fakes'
import { Harness } from '../../test-harness'
import { BoardScreen } from './BoardScreen'

const row = (rank: number, username: string, extra: Partial<BoardRow> = {}): BoardRow => ({
  rank, userId: `u${rank}`, username, avatarBuiltin: 1, photoUrl: null, score: 100 - rank, streak: 0, isMe: false, ...extra,
})

const NAMES = ['ada', 'bo', 'cy', 'dora', 'eli']
const ROWS = NAMES.map((n, i) => row(i + 1, n))

const SIGNED_IN: SessionState = { userId: 'me', isAnonymous: false, email: 'me@example.com' }
const ANONYMOUS: SessionState = { userId: 'anon', isAnonymous: true, email: null }

function account(over: Partial<AccountApi> = {}, session: SessionState = SIGNED_IN, rows: BoardRow[] = ROWS) {
  return {
    onSession: (listener: (s: SessionState) => void) => {
      listener(session)
      return () => {}
    },
    ensureSession: vi.fn().mockResolvedValue(undefined),
    boardToday: vi.fn().mockResolvedValue(rows),
    boardAllTime: vi.fn().mockResolvedValue(rows),
    report: vi.fn().mockResolvedValue(undefined),
    block: vi.fn().mockResolvedValue(undefined),
    ...over,
  } as unknown as AccountApi & { boardToday: ReturnType<typeof vi.fn>; boardAllTime: ReturnType<typeof vi.fn>; report: ReturnType<typeof vi.fn>; block: ReturnType<typeof vi.fn> }
}

function renderBoard(acc: AccountApi) {
  return render(
    <Harness play={fakePlay([])} account={acc} route="/board">
      <BoardScreen />
    </Harness>,
  )
}

describe('BoardScreen', () => {
  it('board signs in anonymously before the first load', async () => {
    // Opened cold at #/board (a restored tab, a shared link): the board rpcs are for signed-in roles only.
    const order: string[] = []
    renderBoard(account({
      ensureSession: vi.fn().mockImplementation(() => {
        order.push('session')
        return Promise.resolve()
      }),
      boardToday: vi.fn().mockImplementation(() => {
        order.push('board')
        return Promise.resolve(ROWS)
      }),
    }))
    await screen.findByRole('list', { name: 'Podium' })
    expect(order.slice(0, 2)).toEqual(['session', 'board'])
  })

  it('a failed sign-in shows the error, and Try again signs in and loads', async () => {
    const ensureSession = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined)
    const acc = account({ ensureSession })
    renderBoard(acc)
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('list', { name: 'Podium' })).toBeInTheDocument()
    expect(ensureSession).toHaveBeenCalledTimes(2)
  })

  it('podium shows 1 2 3 left to right', async () => {
    renderBoard(account())
    const podium = await screen.findByRole('list', { name: 'Podium' })
    const places = within(podium).getAllByRole('listitem')
    expect(places.map((p) => within(p).getByText(/^(ada|bo|cy)$/).textContent)).toEqual(['ada', 'bo', 'cy'])
    const sizes = ['1st place', '2nd place', '3rd place'].map((name) => within(podium).getByRole('img', { name }).style.width)
    expect(sizes).toEqual(['88px', '76px', '64px'])
    const rest = within(screen.getByRole('list', { name: 'Ranking' })).getAllByRole('listitem')
    expect(rest.map((r) => r.textContent)).toEqual([expect.stringContaining('dora'), expect.stringContaining('eli')])
  })

  it('fewer than three rows leave out the missing places', async () => {
    renderBoard(account({}, SIGNED_IN, ROWS.slice(0, 2)))
    const podium = await screen.findByRole('list', { name: 'Podium' })
    expect(within(podium).getAllByRole('listitem')).toHaveLength(2)
    expect(screen.queryByRole('list', { name: 'Ranking' })).not.toBeInTheDocument()
  })

  it('shows an empty board', async () => {
    renderBoard(account({}, SIGNED_IN, []))
    expect(await screen.findByText('Nobody is on the board yet.')).toBeInTheDocument()
  })

  it('highlights the own row, which has no menu', async () => {
    renderBoard(account({}, SIGNED_IN, [...ROWS.slice(0, 3), row(4, 'dora', { isMe: true })]))
    const item = (await screen.findByText('dora')).closest('li')!
    expect(item).toHaveClass('me')
    expect(within(item).queryByRole('button')).not.toBeInTheDocument()
  })

  it('marks a jump in ranks with a gap', async () => {
    renderBoard(account({}, SIGNED_IN, [...ROWS.slice(0, 4), row(37, 'me', { isMe: true })]))
    await screen.findByText('me')
    expect(document.querySelector('.board-gap')).toBeInTheDocument()
  })

  it('report sends p_what photo', async () => {
    const acc = account({}, SIGNED_IN, [...ROWS.slice(0, 3), row(4, 'dora', { photoUrl: '/storage/v1/object/public/avatars/u4/avatar.jpg' })])
    renderBoard(acc)
    fireEvent.click(await screen.findByRole('button', { name: 'More options for dora' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Report photo' }))
    await waitFor(() => expect(acc.report).toHaveBeenCalledWith('u4', 'photo'))
    expect(await screen.findByText("Thanks — we'll look at it")).toBeInTheDocument()
  })

  it('report username is offered without a photo, and Report photo is not', async () => {
    const acc = account()
    renderBoard(acc)
    fireEvent.click(await screen.findByRole('button', { name: 'More options for dora' }))
    expect(screen.queryByRole('menuitem', { name: 'Report photo' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Report username' }))
    await waitFor(() => expect(acc.report).toHaveBeenCalledWith('u4', 'username'))
  })

  it('block hides nothing locally but calls block_player', async () => {
    const acc = account()
    renderBoard(acc)
    fireEvent.click(await screen.findByRole('button', { name: 'More options for dora' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Block' }))
    await waitFor(() => expect(acc.block).toHaveBeenCalledWith('u4'))
    // The server hides blocked rows, so the board is fetched again. This fake still returns dora.
    await waitFor(() => expect(acc.boardToday).toHaveBeenCalledTimes(2))
    expect(await screen.findByText('dora')).toBeInTheDocument()
  })

  it('a block shows what the server returns on the reload', async () => {
    const acc = account()
    acc.boardToday.mockResolvedValueOnce(ROWS).mockResolvedValueOnce(ROWS.filter((r) => r.username !== 'dora'))
    renderBoard(acc)
    fireEvent.click(await screen.findByRole('button', { name: 'More options for dora' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Block' }))
    await waitFor(() => expect(screen.queryByText('dora')).not.toBeInTheDocument())
  })

  it('a failed block says so and does not reload', async () => {
    const acc = account({ block: vi.fn().mockRejectedValue(new Error('x')) })
    renderBoard(acc)
    fireEvent.click(await screen.findByRole('button', { name: 'More options for dora' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Block' }))
    expect(await screen.findByText('That did not work. Nothing was changed.')).toBeInTheDocument()
    expect(acc.boardToday).toHaveBeenCalledTimes(1)
  })

  it('signed-out players see a sign-in prompt and no menus', async () => {
    renderBoard(account({}, ANONYMOUS))
    expect(await screen.findByRole('link', { name: 'Sign in to appear here' })).toHaveAttribute('href', '/profile')
    expect(screen.queryByRole('button', { name: /More options/ })).not.toBeInTheDocument()
  })

  it('the All time tab loads the all-time board', async () => {
    const acc = account()
    renderBoard(acc)
    await screen.findByText('ada')
    fireEvent.click(screen.getByRole('tab', { name: 'All time' }))
    await waitFor(() => expect(acc.boardAllTime).toHaveBeenCalledTimes(1))
    expect(screen.getByRole('tab', { name: 'All time' })).toHaveAttribute('aria-selected', 'true')
  })

  it('keeps showing an error with a retry', async () => {
    const acc = account()
    acc.boardToday.mockRejectedValueOnce(new Error('offline'))
    renderBoard(acc)
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('ada')).toBeInTheDocument()
  })

  it('disables the menu items while another report or block runs', async () => {
    let finish: () => void = () => undefined
    const acc = account({ report: vi.fn().mockImplementation(() => new Promise<void>((resolve) => { finish = resolve })) })
    renderBoard(acc)
    fireEvent.click(await screen.findByRole('button', { name: 'More options for dora' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Report username' }))
    fireEvent.click(screen.getByRole('button', { name: 'More options for eli' }))
    expect(screen.getByRole('menuitem', { name: 'Block' })).toBeDisabled()
    expect(screen.getByRole('menuitem', { name: 'Report username' })).toBeDisabled()
    finish()
    await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Block' })).toBeEnabled())
    expect(acc.report).toHaveBeenCalledTimes(1)
  })

  it('the row menu takes focus, moves with the arrows and gives focus back on Escape', async () => {
    renderBoard(account())
    const opener = await screen.findByRole('button', { name: 'More options for dora' })
    fireEvent.click(opener)
    const username = screen.getByRole('menuitem', { name: 'Report username' })
    expect(username).toHaveFocus()
    fireEvent.keyDown(username, { key: 'ArrowDown' })
    expect(screen.getByRole('menuitem', { name: 'Block' })).toHaveFocus()
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
    expect(username).toHaveFocus()
    fireEvent.keyDown(username, { key: 'Escape' })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })

  it('tabs control the panel and move with the arrow keys', async () => {
    const acc = account()
    renderBoard(acc)
    await screen.findByText('ada')
    const today = screen.getByRole('tab', { name: 'Today' })
    const allTime = screen.getByRole('tab', { name: 'All time' })
    const panel = screen.getByRole('tabpanel')
    expect(today).toHaveAttribute('aria-controls', panel.id)
    expect(panel).toHaveAccessibleName('Today')
    expect(today).toHaveAttribute('tabindex', '0')
    expect(allTime).toHaveAttribute('tabindex', '-1')
    fireEvent.keyDown(today, { key: 'ArrowRight' })
    expect(allTime).toHaveAttribute('aria-selected', 'true')
    expect(allTime).toHaveFocus()
    await waitFor(() => expect(acc.boardAllTime).toHaveBeenCalledTimes(1))
    fireEvent.keyDown(allTime, { key: 'ArrowRight' })
    expect(today).toHaveAttribute('aria-selected', 'true')
    expect(today).toHaveFocus()
  })
})
