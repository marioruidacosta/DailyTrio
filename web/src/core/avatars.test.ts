import { describe, expect, it } from 'vitest'
import { avatarPublicPath, BUILTIN_AVATARS, photoUrl } from './avatars'

describe('avatars', () => {
  it('24 distinct built-in avatars with ids 1 to 24', () => {
    expect(BUILTIN_AVATARS.map((a) => a.id)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1))
    // Ignoring the id, no two drawings are the same.
    const drawing = (a: (typeof BUILTIN_AVATARS)[number]) => [a.background, a.face, a.shape, a.eyes, a.mouth, a.extra]
    const same = (a: unknown[], b: unknown[]) => a.every((v, i) => v === b[i])
    for (const [i, a] of BUILTIN_AVATARS.entries()) {
      for (const b of BUILTIN_AVATARS.slice(i + 1)) expect(same(drawing(a), drawing(b)), `${a.id} and ${b.id}`).toBe(false)
    }
  })

  it('colours are #RRGGBB', () => {
    for (const a of BUILTIN_AVATARS) {
      expect(a.background).toMatch(/^#[0-9A-F]{6}$/)
      expect(a.face).toMatch(/^#[0-9A-F]{6}$/)
    }
    expect(BUILTIN_AVATARS[0]).toEqual({
      id: 1, background: '#FFB4A2', face: '#FFE0C2', shape: 'round', eyes: 'dots', mouth: 'smile', extra: 'none',
    })
  })

  it('avatar public path points into the avatars bucket', () => {
    expect(avatarPublicPath('u1/avatar.jpg')).toBe('/storage/v1/object/public/avatars/u1/avatar.jpg')
    expect(avatarPublicPath('u1/avatar.jpg', 1797127624)).toBe(
      '/storage/v1/object/public/avatars/u1/avatar.jpg?v=1797127624',
    )
    expect(photoUrl('https://x.supabase.co', avatarPublicPath('u1/avatar.jpg', 5))).toBe(
      'https://x.supabase.co/storage/v1/object/public/avatars/u1/avatar.jpg?v=5',
    )
  })

  it('photo url joins without a double slash', () => {
    const path = '/storage/v1/object/public/avatars/u1/avatar.jpg'
    expect(photoUrl('https://x.supabase.co', path)).toBe(`https://x.supabase.co${path}`)
    expect(photoUrl('https://x.supabase.co/', path)).toBe(`https://x.supabase.co${path}`)
    expect(photoUrl('https://x.supabase.co/', path.slice(1))).toBe(`https://x.supabase.co${path}`)
  })
})
