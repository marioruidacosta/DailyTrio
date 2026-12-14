import { PuzzleChrome } from '../../app/PuzzleChrome'
import type { PuzzleScreenProps } from '../puzzle/puzzleProps'
import { FIRST_LINE_GUESSES, useFirstLine } from './useFirstLine'

export function FirstLineScreen(props: PuzzleScreenProps<'first_line'>) {
  const { date, puzzle } = props
  const s = useFirstLine(props)
  const clues = puzzle.attempt.clues ?? []
  return (
    <PuzzleChrome kind="first_line" puzzle={puzzle} date={date} busy={s.busy} error={s.error} onHint={s.onHint} onGiveUp={s.onGiveUp} onRetry={s.onRetry}>
      {/* Once the answer shows, its full opening replaces the cut quote. */}
      {!puzzle.attempt.explanation && <blockquote className="quote-card">{puzzle.public.text}</blockquote>}
      {clues.length > 0 && (
        <div className="row wrap" aria-live="polite">
          {clues.map((c) => (
            <span key={c} className="chip">{c}</span>
          ))}
        </div>
      )}
      {s.wrongGuesses.length > 0 && (
        <div>
          <p className="field-label">Not these</p>
          <ul className="plain-list">
            {s.wrongGuesses.map((g) => (
              <li key={g.id} aria-label={`${g.title}, wrong guess`}>
                <s>{g.title}</s>
              </li>
            ))}
          </ul>
        </div>
      )}
      {s.playing && (
        <>
          <p className="strong" aria-live="polite">{`${s.guessesLeft} of ${FIRST_LINE_GUESSES} left`}</p>
          <div className="fieldset">
            <label htmlFor="first-line-search" className="field-label">Search by title or author</label>
            <input
              id="first-line-search"
              className="field"
              type="text"
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              value={s.query}
              readOnly={s.busy}
              onChange={(e) => s.setQuery(e.target.value)}
            />
          </div>
          {s.query.trim() !== '' && s.results.length === 0 && <p>No matching book</p>}
          <ul className="plain-list book-results">
            {s.results.map((book) => (
              <li key={book.id}>
                <button type="button" className="book-result" disabled={!s.canGuess} onClick={() => s.ask(book)}>
                  <span className="strong">{book.title}</span>
                  <span>{book.author}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {s.pending && (
        <div className="scrim">
          <div role="dialog" aria-modal="true" aria-labelledby="guess-title" className="dialog">
            <h2 id="guess-title">{`Guess ${s.pending.title}?`}</h2>
            <p>{s.pending.author}</p>
            <div className="row">
              <button type="button" className="btn btn-outline" onClick={s.cancel}>Cancel</button>
              <button type="button" className="btn" onClick={() => s.guess(s.pending!)}>Guess</button>
            </div>
          </div>
        </div>
      )}
    </PuzzleChrome>
  )
}
