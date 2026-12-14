import { fireEvent, render, screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { GameError } from '../../api/play'
import type { PlayApi } from '../../api/play'
import type { AccountApi } from '../../api/account'
import { fakeAccount, fullDay } from '../../test-fakes'
import { Harness } from '../../test-harness'
import { PuzzleRoute } from './PuzzleRoute'

const DATE = '2026-12-14'

function renderRoute(play: PlayApi, kind: string, account: AccountApi = fakeAccount()) {
  return render(
    <Harness play={play} account={account} route={`/play/${DATE}/${kind}`}>
      <Routes>
        <Route path="/play/:date/:kind" element={<PuzzleRoute />} />
        <Route path="/today" element={<p>Today page</p>} />
      </Routes>
    </Harness>,
  )
}

describe('PuzzleRoute', () => {
  it('signs in before the day is loaded', async () => {
    const order: string[] = []
    const account = { ...fakeAccount(), ensureSession: () => { order.push('session'); return Promise.resolve() } } as unknown as AccountApi
    const play = { day: () => { order.push('day'); return Promise.resolve(fullDay(DATE)) } } as unknown as PlayApi
    renderRoute(play, 'glyph', account)
    await screen.findByRole('heading', { name: 'Glyph' })
    expect(order).toEqual(['session', 'day'])
  })

  it('shows Try again on a load error and loads again', async () => {
    const day = vi.fn().mockRejectedValueOnce(new GameError('NETWORK')).mockResolvedValue(fullDay(DATE))
    renderRoute({ day } as unknown as PlayApi, 'secret_rule')
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Secret Rule' })).toBeInTheDocument()
  })

  it('keeps a placeholder for kinds without a screen', async () => {
    renderRoute({ day: () => Promise.resolve(fullDay(DATE)) } as unknown as PlayApi, 'shelf_order')
    expect(await screen.findByRole('heading', { name: 'Shelf Order' })).toBeInTheDocument()
    expect(screen.getByText('Coming soon.')).toBeInTheDocument()
  })

  it('sends an unknown kind to Today', async () => {
    renderRoute({ day: () => Promise.resolve(fullDay(DATE)) } as unknown as PlayApi, 'nonsense')
    expect(await screen.findByText('Today page')).toBeInTheDocument()
  })

  it('says so when the day has no puzzle of that kind', async () => {
    const day = { date: DATE, puzzles: fullDay(DATE).puzzles.filter((p) => p.kind !== 'bridge') }
    renderRoute({ day: () => Promise.resolve(day) } as unknown as PlayApi, 'bridge')
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})
