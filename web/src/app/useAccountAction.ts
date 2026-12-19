import { useCallback, useState } from 'react'
import { accountMessage } from './accountMessage'
import { useAction } from './useAction'

/**
 * `useAction` for account calls: the same busy guard, and the failure kept as the sentence to show
 * (the server's reason, like "That username is taken"). `run` returns undefined when it failed or was ignored.
 */
export function useAccountAction() {
  const { busy, run } = useAction()
  const [message, setMessage] = useState<string | null>(null)
  const guarded = useCallback(
    <T,>(action: () => Promise<T>): Promise<T | undefined> =>
      run(async () => {
        setMessage(null)
        try {
          return await action()
        } catch (e) {
          setMessage(accountMessage(e))
          throw e
        }
      }),
    [run],
  )
  const clear = useCallback(() => setMessage(null), [])
  return { busy, message, run: guarded, clear }
}
