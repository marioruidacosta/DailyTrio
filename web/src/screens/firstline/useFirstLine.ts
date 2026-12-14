import { useMemo, useRef, useState } from 'react'
import type { ActionResult, BookChoice } from '../../api/types'
import { useServices } from '../../app/servicesContext'
import { filterBooks } from '../../core/bookSearch'
import type { PuzzleScreenProps } from '../puzzle/puzzleProps'
import { usePuzzleActions } from '../puzzle/usePuzzleActions'

/** Guesses in total; mirrors the server's MAX_FIRST_LINE_GUESSES. */
export const FIRST_LINE_GUESSES = 6

/**
 * The First Line screen state: the typed query, the book awaiting confirmation, and the results (open books only).
 * The query survives a failed call and is cleared after a wrong guess or a finish.
 */
export function useFirstLine({ date, puzzle, apply, reload }: PuzzleScreenProps<'first_line'>) {
  const { play } = useServices()
  const { busy, error, act, onHint, onGiveUp, onRetry, clearError } = usePuzzleActions(date, 'first_line', apply, reload)
  const [query, setQueryState] = useState('')
  const [pending, setPending] = useState<BookChoice | null>(null)
  // True while the error on screen belongs to a guess; Retry would send that book again.
  const failedGuess = useRef(false)

  const { choices } = puzzle.public
  const wrongIds = useMemo(() => puzzle.attempt.guesses ?? [], [puzzle.attempt.guesses])
  const playing = puzzle.attempt.status === 'playing'
  const guessesLeft = Math.max(FIRST_LINE_GUESSES - wrongIds.length, 0)
  const results = useMemo(() => {
    if (!playing) return []
    const guessed = new Set(wrongIds)
    return filterBooks(choices.filter((c) => !guessed.has(c.id)), query)
  }, [playing, wrongIds, choices, query])
  const canGuess = playing && !busy

  const setQuery = (text: string) => {
    if (busy) return
    // The player moved on: do not offer to replay the old guess.
    if (failedGuess.current) {
      failedGuess.current = false
      clearError()
    }
    setQueryState(text)
  }

  const guess = (book: BookChoice) => {
    setPending(null)
    if (!canGuess) return
    void act(async () => {
      failedGuess.current = true
      const result: ActionResult = await play.firstLineGuess(date, book.id)
      failedGuess.current = false
      apply(result)
      const wrongGuess = result.verdict?.type === 'correct' && !result.verdict.correct
      if (wrongGuess || result.attempt.status !== 'playing') setQueryState('')
    })
  }

  const wrongGuesses = wrongIds.map((id) => ({ id, title: choices.find((c) => c.id === id)?.title ?? 'Unknown book' }))

  return {
    busy, error, onHint, onGiveUp, onRetry,
    query, setQuery, results, pending, canGuess, playing, guessesLeft, wrongGuesses,
    ask: (book: BookChoice) => canGuess && setPending(book),
    cancel: () => setPending(null),
    guess,
  }
}
