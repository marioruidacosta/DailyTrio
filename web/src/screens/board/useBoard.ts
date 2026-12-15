import { useCallback, useEffect, useRef, useState } from 'react'
import type { GameError } from '../../api/play'
import type { BoardRow } from '../../api/types'
import { toGameError } from '../../app/errors'
import { useServices } from '../../app/servicesContext'
import { nextSetAt } from '../../core/days'

export type BoardTab = 'today' | 'all_time'

const MAX_TIMEOUT_MS = 2 ** 31 - 1
/** Past 00:00 UTC, so the server has the new day. */
const DAY_SLACK_MS = 2_000

/**
 * The board for the chosen tab. It reloads when the page comes back to the front, after 00:00 UTC on the
 * Today tab, and when the player changes (the own-row mark changes with the player). Blocked players are
 * hidden by the server, so a block only has to call `reload`.
 */
export function useBoard() {
  const { account, now } = useServices()
  const [tab, setTab] = useState<BoardTab>('today')
  const [rows, setRows] = useState<BoardRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<GameError | null>(null)
  const [signedIn, setSignedIn] = useState(false)
  const [player, setPlayer] = useState<string | null>(null)
  const [dayTick, setDayTick] = useState(0)
  const tabRef = useRef(tab)
  const latest = useRef(0)
  const firstPlayer = useRef<string | null>(null)

  const load = useCallback(
    async (which: BoardTab = tabRef.current) => {
      const id = ++latest.current
      setLoading(true)
      try {
        // Every route is an entry point on the web: the board rpcs are granted to signed-in roles only.
        await account.ensureSession()
        if (id !== latest.current) return
        const next = which === 'today' ? await account.boardToday() : await account.boardAllTime()
        if (id !== latest.current) return
        setRows(next)
        setError(null)
      } catch (e) {
        if (id === latest.current) setError(toGameError(e))
      } finally {
        if (id === latest.current) setLoading(false)
      }
    },
    [account],
  )

  useEffect(() => {
    void load()
  }, [load])

  useEffect(
    () =>
      account.onSession((s) => {
        const real = s.userId !== null && !s.isAnonymous
        setSignedIn(real)
        setPlayer(`${s.userId}|${real}`)
      }),
    [account],
  )

  useEffect(() => {
    if (player === null) return
    if (firstPlayer.current === null) {
      firstPlayer.current = player
      return
    }
    if (firstPlayer.current !== player) {
      firstPlayer.current = player
      void load()
    }
  }, [player, load])

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load])

  useEffect(() => {
    if (tab !== 'today') return
    const wait = nextSetAt(now()).getTime() + DAY_SLACK_MS - now().getTime()
    const timer = setTimeout(() => {
      void load()
      setDayTick((t) => t + 1)
    }, Math.min(Math.max(wait, 0), MAX_TIMEOUT_MS))
    return () => clearTimeout(timer)
  }, [tab, dayTick, now, load])

  const selectTab = useCallback(
    (next: BoardTab) => {
      if (next === tabRef.current) return
      tabRef.current = next
      setTab(next)
      setRows([])
      setError(null)
      void load(next)
    },
    [load],
  )

  return { tab, rows, loading, error, signedIn, selectTab, reload: load }
}
