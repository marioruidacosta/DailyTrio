import { dot, segments } from '../../core/glyphGeometry'

/** One alien glyph: its segments on the 3 x 3 dot grid. Decorative; the words next to it carry the meaning. */
export function Glyph({ glyph, size, color = 'currentColor' }: { glyph: number; size: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="-0.3 -0.3 2.6 2.6" aria-hidden="true" focusable="false" className="glyph">
      {segments(glyph).map(([a, b]) => {
        const [x1, y1] = dot(a)
        const [x2, y2] = dot(b)
        return <line key={`${a}-${b}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={0.22} strokeLinecap="round" />
      })}
    </svg>
  )
}
