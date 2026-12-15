import { photoUrl } from '../core/avatars'

/** The project URL from the build settings (`VITE_SUPABASE_URL`), trimmed. */
export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL ?? '').trim()

/** The publishable key from the build settings (`VITE_SUPABASE_PUBLISHABLE_KEY`), trimmed. Never a secret key. */
export const SUPABASE_KEY = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim()

/** The address of a stored photo the server gave as a path relative to the project URL. */
export function photoSrc(relative: string): string {
  return photoUrl(SUPABASE_URL, relative)
}
