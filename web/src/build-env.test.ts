import { describe, expect, it } from 'vitest'
import { requireBuildEnv } from './build-env'

const MESSAGE = 'VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY must be set'

describe('requireBuildEnv', () => {
  it('throws for a missing URL', () => {
    expect(() => requireBuildEnv('production', { VITE_SUPABASE_PUBLISHABLE_KEY: 'k' })).toThrow(MESSAGE)
  })
  it('throws for a missing key', () => {
    expect(() => requireBuildEnv('production', { VITE_SUPABASE_URL: 'https://x.supabase.co' })).toThrow(MESSAGE)
  })
  it('throws for blank values', () => {
    expect(() => requireBuildEnv('production', { VITE_SUPABASE_URL: '  ', VITE_SUPABASE_PUBLISHABLE_KEY: '' })).toThrow(MESSAGE)
  })
  it('passes when both are set', () => {
    expect(() =>
      requireBuildEnv('production', { VITE_SUPABASE_URL: 'https://x.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'k' }),
    ).not.toThrow()
  })
})
