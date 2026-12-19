import { describe, expect, it } from 'vitest'
import { createSafeStorage } from './supabase'

describe('safe storage', () => {
  it('falls back to memory storage when localStorage throws', () => {
    const storage = createSafeStorage(() => {
      throw new DOMException('denied', 'SecurityError')
    })
    storage.setItem('k', 'v')
    expect(storage.getItem('k')).toBe('v')
    storage.removeItem('k')
    expect(storage.getItem('k')).toBeNull()
  })

  it('falls back when only writing throws (quota or private mode)', () => {
    const real = new Map<string, string>()
    const broken = {
      getItem: (k: string) => real.get(k) ?? null,
      setItem: () => { throw new DOMException('full', 'QuotaExceededError') },
      removeItem: (k: string) => { real.delete(k) },
    } as unknown as Storage
    const storage = createSafeStorage(() => broken)
    storage.setItem('k', 'v')
    expect(storage.getItem('k')).toBe('v')
  })

  it('uses localStorage when it works', () => {
    const store = new Map<string, string>()
    const ok = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v) },
      removeItem: (k: string) => { store.delete(k) },
    } as unknown as Storage
    const storage = createSafeStorage(() => ok)
    storage.setItem('k', 'v')
    expect(store.get('k')).toBe('v')
    expect(storage.getItem('k')).toBe('v')
  })
})
