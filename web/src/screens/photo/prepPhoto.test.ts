import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PHOTO_MAX_BYTES, PHOTO_SIZE } from '../../core/photoPolicy'

vi.mock('./imageLoad', () => ({
  loadImage: vi.fn().mockResolvedValue({ naturalWidth: 800, naturalHeight: 600 }),
}))

import { cropFor, prepPhoto } from './prepPhoto'

/** A canvas that records what was drawn, and whose JPEG size depends on the quality asked for. */
function fakeCanvas(sizeAt: (quality: number) => number) {
  const draws: unknown[][] = []
  const qualities: number[] = []
  const ctx = {
    fillStyle: '',
    fillRect: vi.fn(),
    drawImage: (...args: unknown[]) => draws.push(args),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement, cb, type, quality) {
    qualities.push(quality as number)
    cb(new Blob([new Uint8Array(sizeAt(quality as number))], { type: type ?? 'image/jpeg' }))
  })
  let canvas: HTMLCanvasElement | undefined
  const create = document.createElement.bind(document)
  vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
    const el = create(tag)
    if (tag === 'canvas') canvas = el as HTMLCanvasElement
    return el
  })
  return { draws, qualities, canvas: () => canvas! }
}

describe('prepPhoto', () => {
  beforeEach(() => vi.restoreAllMocks())
  afterEach(() => vi.restoreAllMocks())

  it('prepPhoto output is 256 px and under the limit', async () => {
    const fake = fakeCanvas(() => 50_000)
    const blob = await prepPhoto(new Blob(['x']), { x: 100, y: 0, size: 600 })
    expect(fake.canvas().width).toBe(PHOTO_SIZE)
    expect(fake.canvas().height).toBe(PHOTO_SIZE)
    expect(fake.draws[0].slice(1)).toEqual([100, 0, 600, 600, 0, 0, 256, 256])
    expect(blob.type).toBe('image/jpeg')
    expect(blob.size).toBeLessThanOrEqual(PHOTO_MAX_BYTES)
    expect(fake.qualities).toEqual([0.9])
  })

  it('lowers the quality in steps of 0.1 until it fits', async () => {
    const fake = fakeCanvas((q) => (q > 0.65 ? 300_000 : 100_000))
    const blob = await prepPhoto(new Blob(['x']), { x: 0, y: 0, size: 600 })
    expect(fake.qualities).toEqual([0.9, 0.8, 0.7, 0.6])
    expect(blob.size).toBe(100_000)
  })

  it('accepts exactly the limit', async () => {
    fakeCanvas(() => PHOTO_MAX_BYTES)
    await expect(prepPhoto(new Blob(['x']), { x: 0, y: 0, size: 600 })).resolves.toBeInstanceOf(Blob)
  })

  it('throws photo too large when 0.5 still does not fit', async () => {
    const fake = fakeCanvas(() => PHOTO_MAX_BYTES + 1)
    await expect(prepPhoto(new Blob(['x']), { x: 0, y: 0, size: 600 })).rejects.toThrow('photo too large')
    expect(fake.qualities).toEqual([0.9, 0.8, 0.7, 0.6, 0.5])
  })

  it('fails when the canvas cannot make a JPEG', async () => {
    fakeCanvas(() => 1)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(null))
    await expect(prepPhoto(new Blob(['x']), { x: 0, y: 0, size: 600 })).rejects.toThrow()
  })
})

describe('cropFor', () => {
  it('centres the largest square at zoom 1', () => {
    expect(cropFor(800, 600, 1, 0.5, 0.5)).toEqual({ x: 100, y: 0, size: 600 })
    expect(cropFor(600, 800, 1, 0.5, 0.5)).toEqual({ x: 0, y: 100, size: 600 })
  })

  it('zooms into a smaller square and moves it', () => {
    expect(cropFor(800, 600, 2, 0, 0)).toEqual({ x: 0, y: 0, size: 300 })
    expect(cropFor(800, 600, 2, 1, 1)).toEqual({ x: 500, y: 300, size: 300 })
  })

  it('keeps the square inside the picture', () => {
    const c = cropFor(800, 600, 1.5, 3, -2)
    expect(c.x + c.size).toBeLessThanOrEqual(800)
    expect(c.x).toBeGreaterThanOrEqual(0)
    expect(c.y).toBeGreaterThanOrEqual(0)
  })
})
