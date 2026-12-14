import { PHOTO_MAX_BYTES, PHOTO_SIZE } from '../../core/photoPolicy'
import { loadImage } from './imageLoad'

/** A square in the picked picture's own pixels. */
export interface Crop { x: number; y: number; size: number }

const FIRST_QUALITY = 90
const QUALITY_STEP = 10
const LOWEST_QUALITY = 50

/**
 * The square the sliders show: the biggest square of the picture divided by [zoom] (1 or more), placed by
 * [px] and [py] (0 = left/top edge, 1 = right/bottom edge), always inside the picture.
 */
export function cropFor(width: number, height: number, zoom: number, px: number, py: number): Crop {
  const size = Math.min(width, height) / Math.max(zoom, 1)
  const clamp = (v: number) => Math.min(1, Math.max(0, v))
  return { x: (width - size) * clamp(px), y: (height - size) * clamp(py), size }
}

function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('could not make a JPEG'))), 'image/jpeg', quality),
  )
}

/**
 * [crop] of [file], scaled to PHOTO_SIZE x PHOTO_SIZE, as a JPEG within PHOTO_MAX_BYTES. The quality starts
 * at 0.9 and drops by 0.1 until it fits; below 0.5 it throws `Error('photo too large')`.
 */
export async function prepPhoto(file: Blob, crop: Crop): Promise<Blob> {
  const img = await loadImage(file)
  const canvas = document.createElement('canvas')
  canvas.width = PHOTO_SIZE
  canvas.height = PHOTO_SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no canvas')
  ctx.fillStyle = '#fff' // a transparent picture must not turn black
  ctx.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE)
  ctx.drawImage(img, crop.x, crop.y, crop.size, crop.size, 0, 0, PHOTO_SIZE, PHOTO_SIZE)
  for (let quality = FIRST_QUALITY; quality >= LOWEST_QUALITY; quality -= QUALITY_STEP) {
    const blob = await toJpeg(canvas, quality / 100)
    if (blob.size <= PHOTO_MAX_BYTES) return blob
  }
  throw new Error('photo too large')
}
