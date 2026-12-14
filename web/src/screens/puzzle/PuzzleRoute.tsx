import { Link, Navigate, useParams } from 'react-router-dom'
import { ErrorBanner } from '../../app/ErrorBanner'
import { KIND_STYLE } from '../../app/kindStyle'
import { KINDS } from '../../core/kinds'
import type { Kind } from '../../core/kinds'
import { BridgeScreen } from '../bridge/BridgeScreen'
import { FirstLineScreen } from '../firstline/FirstLineScreen'
import { GlyphScreen } from '../glyph/GlyphScreen'
import { RuleScreen } from '../rule/RuleScreen'
import './puzzle.css'
import { usePuzzle } from './usePuzzle'

/** `#/play/:date/:kind`: loads the puzzle, then hands it to the screen of its kind. */
export function PuzzleRoute() {
  const { date = '', kind = '' } = useParams()
  if (!KINDS.includes(kind as Kind)) return <Navigate to="/today" replace />
  return <LoadedPuzzle key={`${date}/${kind}`} date={date} kind={kind as Kind} />
}

function LoadedPuzzle({ date, kind }: { date: string; kind: Kind }) {
  const { puzzle, error, loading, reload, apply } = usePuzzle(date, kind)
  const back = puzzle?.attempt.practice ? `/practice/${date}` : '/today'
  const props = { date, apply, reload }
  return (
    <main className="screen">
      <header className="back-header">
        <Link to={back} className="back-link">Back</Link>
      </header>
      {error && !puzzle && <ErrorBanner error={error} onRetry={reload} />}
      {loading && !puzzle && !error && <p role="status" className="center soft">Loading…</p>}
      {puzzle?.kind === 'secret_rule' && <RuleScreen {...props} puzzle={puzzle} />}
      {puzzle?.kind === 'glyph' && <GlyphScreen {...props} puzzle={puzzle} />}
      {puzzle?.kind === 'bridge' && <BridgeScreen {...props} puzzle={puzzle} />}
      {puzzle?.kind === 'first_line' && <FirstLineScreen {...props} puzzle={puzzle} />}
      {puzzle?.kind === 'shelf_order' && (
        <>
          <h1 style={{ color: KIND_STYLE[puzzle.kind].accent }}>{KIND_STYLE[puzzle.kind].title}</h1>
          <p className="soft">Coming soon.</p>
        </>
      )}
    </main>
  )
}
