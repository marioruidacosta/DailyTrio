import type { VitePWAOptions } from 'vite-plugin-pwa'

type Workbox = NonNullable<VitePWAOptions['workbox']>

/**
 * The service worker caches the app shell only: no Supabase request is ever cached, so there is no offline play.
 * The words, the photo-check model and the two lazy photo-check chunks (TensorFlow.js and nsfwjs, about 2 MB)
 * stay out of the precache, so only a player who uploads a photo ever downloads them.
 * The chunk names are fixed by `manualChunks` in vite.config.ts.
 */
export const workboxOptions: Workbox = {
  navigateFallback: 'index.html',
  runtimeCaching: [],
  // A new worker takes over at once; register.ts reloads the page when the player next returns to it.
  skipWaiting: true,
  clientsClaim: true,
  globIgnores: ['words/**', 'nsfw/**', 'assets/tfjs-*.js', 'assets/nudity-*.js'],
}
