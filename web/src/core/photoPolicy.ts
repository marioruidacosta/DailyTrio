/** Rules for a photo avatar (PhotoPolicy.kt). The server enforces the size; the browser enforces the content check. */
export const PHOTO_SIZE = 256
export const PHOTO_MAX_BYTES = 204_800

const EXPLICIT_LIMIT = 0.5
const SEXY_LIMIT = 0.7

/**
 * `scores` are the nudity model's class probabilities by name (drawings, hentai, neutral, porn, sexy).
 * Refused when porn + hentai reach 0.5, or sexy reaches 0.7.
 */
export function isRefused(scores: Record<string, number>): boolean {
  const explicit = (scores.porn ?? 0) + (scores.hentai ?? 0)
  return explicit >= EXPLICIT_LIMIT || (scores.sexy ?? 0) >= SEXY_LIMIT
}
