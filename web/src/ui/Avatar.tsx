import { useState } from 'react'
import { BUILTIN_AVATARS } from '../core/avatars'
import type { AvatarSpec } from '../core/avatars'

interface AvatarProps {
  spec?: AvatarSpec
  /** Absolute URL. Laid over the drawing, so a photo that is loading or fails leaves the drawing showing. */
  photoUrl?: string | null
  size: number
  label: string
}

const INK = '#2B2B2B'

/** The built-in drawing on a 100 x 100 canvas; the same shapes as AvatarImage.kt. */
function Drawing({ spec }: { spec: AvatarSpec }) {
  const eyeY = 47
  const left = { x: 38, y: eyeY }
  const right = { x: 62, y: eyeY }
  const mouthTop = 62
  const line = { stroke: INK, strokeWidth: 2.5, fill: 'none' }

  return (
    <svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true" focusable="false" data-testid="avatar-drawing">
      <rect width="100" height="100" fill={spec.background} />
      {spec.shape === 'round' && <circle cx="50" cy="54" r="34" fill={spec.face} />}
      {spec.shape === 'square' && <rect x="17" y="20" width="66" height="68" rx="14" fill={spec.face} />}
      {spec.shape === 'oval' && <ellipse cx="50" cy="54" rx="30" ry="36" fill={spec.face} />}

      {spec.eyes === 'dots' &&
        [left, right].map((c) => <circle key={c.x} cx={c.x} cy={c.y} r="3" fill={INK} />)}
      {spec.eyes === 'wide' &&
        [left, right].map((c) => <circle key={c.x} cx={c.x} cy={c.y} r="5" fill={INK} />)}
      {spec.eyes === 'happy' &&
        [left, right].map((c) => (
          <path key={c.x} d={`M ${c.x - 5} ${c.y + 1} A 5 4 0 0 1 ${c.x + 5} ${c.y + 1}`} {...line} />
        ))}
      {spec.eyes === 'sleepy' &&
        [left, right].map((c) => (
          <line key={c.x} x1={c.x - 4.5} y1={c.y} x2={c.x + 4.5} y2={c.y} {...line} />
        ))}

      {spec.mouth === 'smile' && (
        <path d={`M 60 ${mouthTop + 2} A 10 6 0 0 1 40 ${mouthTop + 2}`} {...line} />
      )}
      {spec.mouth === 'grin' && (
        <path d={`M 62 ${mouthTop + 3} A 12 7 0 0 1 38 ${mouthTop + 3} Z`} fill={INK} />
      )}
      {spec.mouth === 'flat' && (
        <line x1="42" y1={mouthTop + 3} x2="58" y2={mouthTop + 3} {...line} />
      )}
      {spec.mouth === 'open' && <ellipse cx="50" cy={mouthTop + 5} rx="5" ry="5" fill={INK} />}

      {spec.extra === 'glasses' && (
        <g data-testid="avatar-glasses" stroke={INK} fill="none">
          <circle cx={left.x} cy={left.y} r="7.5" strokeWidth="2.5" />
          <circle cx={right.x} cy={right.y} r="7.5" strokeWidth="2.5" />
          <line x1={left.x + 7.5} y1={eyeY} x2={right.x - 7.5} y2={eyeY} strokeWidth="2" />
        </g>
      )}
      {spec.extra === 'hat' && (
        <rect data-testid="avatar-hat" x="22" y="12" width="56" height="12" rx="5" fill={INK} />
      )}
      {spec.extra === 'blush' && (
        <g data-testid="avatar-blush" fill="#FF5C7A" fillOpacity="0.4">
          <circle cx="31" cy="57" r="5" />
          <circle cx="69" cy="57" r="5" />
        </g>
      )}
    </svg>
  )
}

/** A player's picture: the drawing, with the photo over it when there is one. Announced as one image. */
export function Avatar({ spec, photoUrl, size, label }: AvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const shown = spec ?? BUILTIN_AVATARS[0]
  const showPhoto = photoUrl != null && photoUrl !== failedUrl
  return (
    <span
      role="img"
      aria-label={label}
      style={{
        display: 'inline-block',
        position: 'relative',
        width: size,
        height: size,
        borderRadius: '50%',
        overflow: 'hidden',
        flex: 'none',
      }}
    >
      <Drawing spec={shown} />
      {showPhoto && (
        <img
          data-testid="avatar-photo"
          src={photoUrl}
          alt=""
          width={size}
          height={size}
          onError={() => setFailedUrl(photoUrl)}
          style={{ position: 'absolute', inset: 0, objectFit: 'cover' }}
        />
      )}
    </span>
  )
}
