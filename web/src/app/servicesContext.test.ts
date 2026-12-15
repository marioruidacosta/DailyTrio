import { describe, expect, it, vi } from 'vitest'

vi.mock('../api/supabase', () => ({ supabaseClient: vi.fn(() => ({})) }))
vi.mock('../api/account', () => ({ createAccount: vi.fn(() => ({ accessToken: vi.fn() })) }))

import { createAccount } from '../api/account'
import { productionServices } from './servicesContext'

describe('productionServices', () => {
  it('builds the real clients once and shares them', () => {
    const first = productionServices()
    expect(productionServices()).toBe(first)
    expect(createAccount).toHaveBeenCalledTimes(1)
  })
})
