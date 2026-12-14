import type { GameError } from '../api/play'
import { errorMessage } from './errors'

/** A retry message that sits above the content, so what the player typed stays on screen. */
export function ErrorBanner({ error, onRetry }: { error: GameError; onRetry: () => void }) {
  return (
    <div className="banner banner-error">
      <p role="status">{errorMessage(error)}</p>
      <button type="button" className="btn" onClick={onRetry}>
        Try again
      </button>
    </div>
  )
}
