export type FaceShape = 'round' | 'square' | 'oval'
export type Eyes = 'dots' | 'happy' | 'wide' | 'sleepy'
export type Mouth = 'smile' | 'grin' | 'flat' | 'open'
export type Extra = 'none' | 'glasses' | 'hat' | 'blush'

/** A built-in avatar, drawn by the app from this spec. Colours are #RRGGBB. Same table as Avatars.kt. */
export interface AvatarSpec {
  id: number
  background: string
  face: string
  shape: FaceShape
  eyes: Eyes
  mouth: Mouth
  extra: Extra
}

const a = (
  id: number, background: string, face: string, shape: FaceShape, eyes: Eyes, mouth: Mouth, extra: Extra,
): AvatarSpec => ({ id, background, face, shape, eyes, mouth, extra })

/** Ids 1..24, all different. */
export const BUILTIN_AVATARS: AvatarSpec[] = [
  a(1, '#FFB4A2', '#FFE0C2', 'round', 'dots', 'smile', 'none'),
  a(2, '#B5E48C', '#FFD6A5', 'square', 'happy', 'grin', 'none'),
  a(3, '#99D9EA', '#F4C7A1', 'oval', 'wide', 'open', 'none'),
  a(4, '#CDB4DB', '#FFE0C2', 'round', 'sleepy', 'flat', 'none'),
  a(5, '#FFD166', '#E9B98F', 'square', 'dots', 'grin', 'glasses'),
  a(6, '#8ECAE6', '#FFD6A5', 'oval', 'happy', 'smile', 'hat'),
  a(7, '#F4A6C0', '#F4C7A1', 'round', 'wide', 'smile', 'blush'),
  a(8, '#A8DADC', '#E9B98F', 'square', 'sleepy', 'open', 'none'),
  a(9, '#FFC8A2', '#C68B59', 'oval', 'dots', 'smile', 'glasses'),
  a(10, '#D4E09B', '#FFE0C2', 'round', 'happy', 'flat', 'hat'),
  a(11, '#BDB2FF', '#C68B59', 'square', 'wide', 'grin', 'blush'),
  a(12, '#FFADAD', '#F4C7A1', 'oval', 'sleepy', 'smile', 'none'),
  a(13, '#90DBF4', '#8D5524', 'round', 'dots', 'grin', 'none'),
  a(14, '#FDE4CF', '#E9B98F', 'square', 'happy', 'open', 'glasses'),
  a(15, '#CFBAF0', '#8D5524', 'oval', 'wide', 'flat', 'hat'),
  a(16, '#B9FBC0', '#C68B59', 'round', 'sleepy', 'smile', 'blush'),
  a(17, '#FFCFD2', '#8D5524', 'square', 'dots', 'smile', 'none'),
  a(18, '#F1C0E8', '#FFD6A5', 'oval', 'happy', 'grin', 'glasses'),
  a(19, '#FBF8CC', '#F4C7A1', 'round', 'wide', 'open', 'hat'),
  a(20, '#98F5E1', '#E9B98F', 'square', 'sleepy', 'grin', 'blush'),
  a(21, '#FFB5A7', '#FFE0C2', 'oval', 'dots', 'open', 'hat'),
  a(22, '#A0C4FF', '#8D5524', 'round', 'happy', 'smile', 'glasses'),
  a(23, '#FDFFB6', '#C68B59', 'square', 'wide', 'smile', 'none'),
  a(24, '#CAFFBF', '#FFD6A5', 'oval', 'sleepy', 'flat', 'blush'),
]

/**
 * Public URL, relative to the project URL, of a stored avatar. `path` is the bucket path (`<uid>/avatar.jpg`);
 * `version` (epoch seconds of `photo_set_at`) is added as `?v=` like the board does, so a replaced photo gets a new address.
 */
export function avatarPublicPath(path: string, version?: number | null): string {
  return '/storage/v1/object/public/avatars/' + path.replace(/^\/+/, '') + (version != null ? `?v=${version}` : '')
}

/** Joins the project URL and a relative storage path with exactly one slash between them. */
export function photoUrl(base: string, relative: string): string {
  return base.replace(/\/+$/, '') + '/' + relative.replace(/^\/+/, '')
}
