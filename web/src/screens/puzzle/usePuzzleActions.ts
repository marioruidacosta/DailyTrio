import { useCallback, useRef } from 'react'
import type { ActionResult } from '../../api/types'
import { useAction } from '../../app/useAction'
import { useServices } from '../../app/servicesContext'
import type { Kind } from '../../core/kinds'

/**
 * The player actions every puzzle screen shares. Everything goes through one busy guard (`act`), including Hint and
 * Give up. `onRetry` repeats the last failed action; when the attempt is already over on the server it reloads instead, and an
 * invalid item is dropped, not resent.
 */
export function usePuzzleActions(date: string, kind: Kind, apply: (result: ActionResult) => void, reload: () => void) {
  const { play } = useServices()
  const { busy, error, run, clearError } = useAction()
  const last = useRef<(() => Promise<unknown>) | null>(null)

  const act = useCallback(
    <T,>(action: () => Promise<T>) =>
      run(() => {
        last.current = action
        return action()
      }),
    [run],
  )

  const onHint = useCallback(() => void act(async () => apply(await play.hint(date, kind))), [act, apply, play, date, kind])
  const onGiveUp = useCallback(() => void act(async () => apply(await play.giveUp(date, kind))), [act, apply, play, date, kind])

  const onRetry = useCallback(() => {
    if (error?.code === 'FINISHED') {
      clearError()
      reload()
    } else if (error?.code === 'INVALID_ITEM') {
      // The server refused the item itself; sending it again would fail the same way.
      clearError()
    } else if (last.current) {
      void run(last.current)
    }
  }, [error, clearError, reload, run])

  return { busy, error, act, onHint, onGiveUp, onRetry, clearError }
}
