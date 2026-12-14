import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Avatar } from './Avatar'
import { BUILTIN_AVATARS } from '../core/avatars'

const spec = (id: number) => BUILTIN_AVATARS.find((a) => a.id === id)!

describe('Avatar', () => {
  it('Avatar draws the glasses extra for avatar 5', () => {
    render(<Avatar spec={spec(5)} size={64} label="Player" />)
    expect(screen.getByRole('img', { name: 'Player' })).toBeInTheDocument()
    expect(screen.getByTestId('avatar-glasses')).toBeInTheDocument()
    expect(screen.queryByTestId('avatar-hat')).toBeNull()
  })

  it('draws the hat and blush extras', () => {
    const { unmount } = render(<Avatar spec={spec(6)} size={64} label="A" />)
    expect(screen.getByTestId('avatar-hat')).toBeInTheDocument()
    unmount()
    render(<Avatar spec={spec(7)} size={64} label="B" />)
    expect(screen.getByTestId('avatar-blush')).toBeInTheDocument()
  })

  it('draws no extra for avatar 1', () => {
    render(<Avatar spec={spec(1)} size={64} label="A" />)
    expect(screen.queryByTestId(/^avatar-(glasses|hat|blush)$/)).toBeNull()
  })

  it('lays the photo over the drawing', () => {
    render(<Avatar spec={spec(1)} photoUrl="https://x.test/p.jpg" size={64} label="A" />)
    expect(screen.getByTestId('avatar-photo')).toHaveAttribute('src', 'https://x.test/p.jpg')
    expect(screen.getByTestId('avatar-drawing')).toBeInTheDocument()
  })

  it('falls back to the first avatar without a spec', () => {
    render(<Avatar size={32} label="A" />)
    expect(screen.getByTestId('avatar-drawing')).toBeInTheDocument()
  })
})
