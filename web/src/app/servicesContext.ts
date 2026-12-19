import { createContext, useContext } from 'react'
import { createAdmin } from '../api/admin'
import type { AdminApi } from '../api/admin'
import { createAccount } from '../api/account'
import type { AccountApi } from '../api/account'
import { createPlay } from '../api/play'
import type { PlayApi } from '../api/play'
import { supabaseClient } from '../api/supabase'
import { SUPABASE_KEY, SUPABASE_URL } from './env'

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

/** The real clients, from the VITE_ build settings. Needs a browser (storage). */
export function createProductionServices(): Services {
  const account = createAccount(supabaseClient())
  const options = { publishableKey: SUPABASE_KEY }
  const token = (force?: boolean) => account.accessToken(force)
  return { play: createPlay(SUPABASE_URL, token, options), account, admin: createAdmin(SUPABASE_URL, token, options), now: () => new Date() }
}

let production: Services | null = null

/** The real clients, built on first use and then shared for the page's life (StrictMode renders twice). */
export function productionServices(): Services {
  production ??= createProductionServices()
  return production
}
