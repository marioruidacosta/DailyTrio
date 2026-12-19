import { describe, expect, it } from 'vitest'
import { isRefused, PHOTO_MAX_BYTES, PHOTO_SIZE } from './photoPolicy'

const scores = (porn = 0, hentai = 0, sexy = 0) => ({ drawings: 0, hentai, neutral: 0, porn, sexy })

describe('photoPolicy', () => {
  it('refuses at the thresholds', () => {
    expect(isRefused(scores(0.3, 0.2))).toBe(true)
    expect(isRefused(scores(0, 0, 0.69))).toBe(false)
    expect(isRefused(scores(0, 0, 0.7))).toBe(true)
  })

  it('refuses porn + hentai at 0.5', () => {
    expect(isRefused(scores(0.5, 0))).toBe(true)
    expect(isRefused(scores(0, 0.5))).toBe(true)
  })

  it('refuses sexy at 0.7', () => {
    expect(isRefused(scores(0, 0, 0.7))).toBe(true)
    expect(isRefused(scores(0, 0, 0.95))).toBe(true)
  })

  it('allows 0.49 explicit and 0.69 sexy', () => {
    expect(isRefused(scores(0.49, 0))).toBe(false)
    expect(isRefused(scores(0, 0, 0.69))).toBe(false)
  })

  it('accepts a neutral photo', () => {
    expect(isRefused({ drawings: 0.05, hentai: 0.01, neutral: 0.93, porn: 0.005, sexy: 0.005 })).toBe(false)
  })

  it('porn and hentai just under the threshold pass', () => {
    expect(isRefused(scores(0.3, 0.19))).toBe(false)
  })

  it('missing classes count as zero', () => {
    expect(isRefused({})).toBe(false)
  })

  it('size limits match the server', () => {
    expect(PHOTO_SIZE).toBe(256)
    expect(PHOTO_MAX_BYTES).toBe(204_800)
  })
})
