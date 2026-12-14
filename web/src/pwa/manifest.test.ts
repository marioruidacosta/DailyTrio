import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { workboxOptions } from './workboxOptions'

const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'))

describe('manifest', () => {
  it('has the Brainshelf name and the app scope', () => {
    expect(manifest).toMatchObject({
      name: 'Brainshelf',
      short_name: 'Brainshelf',
      start_url: '/DailyTrio/app/',
      scope: '/DailyTrio/app/',
      display: 'standalone',
      background_color: '#F7F1E3',
      theme_color: '#1F7A74',
    })
  })

  it('lists icons that exist', () => {
    const sources = manifest.icons.map((i: { src: string }) => i.src)
    expect(sources).toContain('icons/icon-192.png')
    expect(sources).toContain('icons/icon-512.png')
    expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true)
    for (const src of sources) expect(() => readFileSync(`public/${src}`)).not.toThrow()
  })
})

describe('service worker config', () => {
  it('caches no Supabase requests', () => {
    expect(workboxOptions.runtimeCaching).toEqual([])
  })

  it('takes over at once', () => {
    expect(workboxOptions.skipWaiting).toBe(true)
    expect(workboxOptions.clientsClaim).toBe(true)
  })

  it('falls back to the app shell', () => {
    expect(workboxOptions.navigateFallback).toBe('index.html')
  })

  it('keeps words, the photo model and the lazy photo-check chunks out of the precache', () => {
    expect(workboxOptions.globIgnores).toEqual(
      expect.arrayContaining(['words/**', 'nsfw/**', 'assets/tfjs-*.js', 'assets/nudity-*.js']),
    )
  })
})
