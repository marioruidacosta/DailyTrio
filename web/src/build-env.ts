const REQUIRED = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY'] as const

/** Throws when a build lacks the Supabase settings; a site built without them cannot reach the game. */
export function requireBuildEnv(env: Record<string, string | undefined>): void {
  if (REQUIRED.some((name) => (env[name] ?? '').trim() === '')) {
    throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY must be set')
  }
}
