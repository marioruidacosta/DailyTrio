import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './app/App'
import { fakeAccount, fakeAdmin, fakePlay, fullDay } from './test-fakes'

describe('App', () => {
  it('renders the Brainshelf title', async () => {
    const services = {
      play: fakePlay([fullDay('2026-12-14')]),
      account: fakeAccount(),
      admin: fakeAdmin(),
      now: () => new Date('2026-12-14T20:00:00Z'),
    }
    render(<App services={services} />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Brainshelf' })).toBeInTheDocument()
  })
})
