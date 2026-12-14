import { createContext, useContext } from 'react'
import { createAdmin } from '../api/admin'
import type { AdminApi } from '../api/admin'
import { createAccount } from '../api/account'
import type { AccountApi } from '../api/account'
import { createPlay } from '../api/play'
import type { PlayApi } from '../api/play'
import { supabaseClient } from '../api/supabase'

/** What screens need from outside: the backend clients and the clock. Tests inject fakes. */
export interface Services {
  play: PlayApi
  account: AccountApi
  admin: AdminApi
  now: () => Date
}

export const ServicesContext = createContext<Services | null>(null)

export function useServices(): Services {
  const services = useContext(ServicesContext)
  if (!services) throw new Error('useServices needs a ServicesProvider')
  return services
}

/** The real clients, from the VITE_ build settings. Needs a browser (storage); built once by App. */
export function createProductionServices(): Services {
  const account = createAccount(supabaseClient())
  const baseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim()
  const options = { publishableKey: (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim() }
  const token = (force?: boolean) => account.accessToken(force)
  return { play: createPlay(baseUrl, token, options), account, admin: createAdmin(baseUrl, token, options), now: () => new Date() }
}
