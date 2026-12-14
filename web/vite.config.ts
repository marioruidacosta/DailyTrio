/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { workboxOptions } from './src/pwa/workboxOptions'
import { requireBuildEnv } from './src/build-env'

export default defineConfig(({ command, mode }) => {
  // A production build without the Supabase settings would deploy a site that cannot reach the game: fail it instead.
  if (command === 'build') requireBuildEnv(mode, { ...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env })
  return {
    base: '/DailyTrio/app/',
    plugins: [
      react(),
      // The manifest is a hand-written file in public/ and the page registers the worker itself (src/pwa/register.ts).
      VitePWA({ manifest: false, injectRegister: false, registerType: 'autoUpdate', workbox: workboxOptions }),
    ],
    build: {
      rollupOptions: {
        output: {
          // Stable names for the lazy photo-check chunks, so the service worker can leave them out of its precache.
          manualChunks(id) {
            // Small CommonJS helpers that both the page and the lazy chunks use: keep them out of the lazy chunk,
            // or the page would import (and preload) all of TensorFlow.js for them.
            if (id.includes('commonjsHelpers')) return 'helpers'
            if (id.includes('node_modules/@tensorflow/')) return 'tfjs'
            if (id.includes('node_modules/nsfwjs/')) return 'nudity'
          },
        },
      },
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test-setup.ts'],
      globals: false,
    },
  }
})
