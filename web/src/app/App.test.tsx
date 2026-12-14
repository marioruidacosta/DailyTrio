import { render, screen } from '@testing-library/react'
import type { AccountApi } from '../api/account'
import { beforeEach, describe, expect, it } from 'vitest'
import { fakeAccount, fakeAdmin, fakePlay, fullDay } from '../test-fakes'
import { App } from './App'

const services = () => ({
  play: fakePlay([fullDay('2026-12-14')], { '2026-12-14': fullDay('2026-12-14') }),
  account: fakeAccount(),
  admin: fakeAdmin(),
  now: () => new Date('2026-12-14T20:00:00Z'),
})

describe('App', () => {
  beforeEach(() => {
    window.location.hash = ''
  })

  it('opens on Today and has the bottom bar', async () => {
    render(<App services={services()} />)
    expect(await screen.findAllByRole('heading', { level: 2 })).toHaveLength(5)
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(Array.from(nav.querySelectorAll('a')).map((a) => a.textContent)).toEqual(['Today', 'Board', 'Profile', 'About'])
    expect(window.location.hash).toBe('#/today')
  })

  it('sends an unknown route to Today', async () => {
    window.location.hash = '#/nowhere'
    render(<App services={services()} />)
    await screen.findAllByRole('heading', { level: 2 })
    expect(window.location.hash).toBe('#/today')
  })

  it('shows a placeholder for a puzzle route without a screen yet', async () => {
    window.location.hash = '#/play/2026-12-14/first_line'
    render(<App services={services()} />)
    expect(await screen.findByRole('heading', { name: 'First Line' })).toBeInTheDocument()
  })

  it('opens the Board and the Profile', async () => {
    const account = {
      onSession: (l: (s: { userId: string | null; isAnonymous: boolean; email: string | null }) => void) => {
        l({ userId: null, isAnonymous: false, email: null })
        return () => {}
      },
      boardToday: () => Promise.resolve([]),
    } as unknown as AccountApi
    window.location.hash = '#/board'
    const { unmount } = render(<App services={{ ...services(), account }} />)
    expect(await screen.findByRole('tab', { name: 'All time' })).toBeInTheDocument()
    unmount()
    window.location.hash = '#/profile'
    render(<App services={{ ...services(), account }} />)
    expect(await screen.findByRole('heading', { name: 'Sign in to join the leaderboard' })).toBeInTheDocument()
  })
})
