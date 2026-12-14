import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'

/** The minimal storage the Supabase auth client needs. */
export interface AuthStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

/**
 * localStorage, or an in-memory map for this visit when it throws (Safari private mode, blocked site data).
 * Reads and writes are guarded one by one, so a store that fails later still leaves the game playable.
 */
export function createSafeStorage(getLocal: () => Storage = () => window.localStorage): AuthStorage {
  const memory = new Map<string, string>()
  let local: Storage | null = null
  try {
    local = getLocal()
    const probe = '__brainshelf_probe__'
    local.setItem(probe, '1')
    local.removeItem(probe)
  } catch {
    local = null
  }
  return {
    getItem(key) {
      if (local) {
        try {
          return local.getItem(key)
        } catch {
          local = null
        }
      }
      return memory.get(key) ?? null
    },
    setItem(key, value) {
      if (local) {
        try {
          local.setItem(key, value)
          return
        } catch {
          local = null
        }
      }
      memory.set(key, value)
    },
    removeItem(key) {
      memory.delete(key)
      if (local) {
        try {
          local.removeItem(key)
        } catch {
          local = null
        }
      }
    },
  }
}

let client: SupabaseClient | null = null

/** The one Supabase client, from the `VITE_` build settings. The session is kept in the safe storage above. */
export function supabaseClient(): SupabaseClient {
  if (!client) {
    const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim()
    const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim()
    client = createClient(url, key, {
      auth: {
        storage: createSafeStorage(),
        autoRefreshToken: true,
        persistSession: true,
        // Hash routing owns the URL fragment; sign-in is by emailed code, never by a link.
        detectSessionInUrl: false,
      },
    })
  }
  return client
}
