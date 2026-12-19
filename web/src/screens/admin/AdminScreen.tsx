import { useCallback, useEffect, useState } from 'react'
import { AdminError } from '../../api/admin'
import type { FlaggedPlayer, Hideable } from '../../api/admin'
import { useAction } from '../../app/useAction'
import { photoSrc } from '../../app/env'
import { shortDate } from '../../app/format'
import { useServices } from '../../app/servicesContext'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { adminMessage } from './adminMessage'
import './admin.css'

const DAY_MS = 24 * 60 * 60 * 1000

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

function age(createdAt: string, now: Date): string {
  const created = Date.parse(createdAt)
  if (Number.isNaN(created)) return 'unknown'
  const days = Math.floor((now.getTime() - created) / DAY_MS)
  return days < 1 ? 'less than a day' : plural(days, 'day')
}

function lastReport(at: string | null): string {
  if (!at) return 'none'
  return `${shortDate(at.slice(0, 10))}, ${at.slice(11, 16)} UTC`
}

const nameOf = (p: FlaggedPlayer) => p.username ?? 'unnamed player'

function PlayerRow(props: {
  player: FlaggedPlayer
  now: Date
  busy: boolean
  onRestore: (what: Hideable) => void
  onRemove: () => void
}) {
  const { player, now, busy } = props
  const name = nameOf(player)
  const photo = player.photoUrl ? photoSrc(player.photoUrl) : null
  return (
    <li className="card admin-row" aria-label={name}>
      <div className="row">
        {photo && <img className="admin-photo" src={photo} alt={`Photo of ${name}`} width={72} height={72} />}
        <h2>{name}</h2>
      </div>
      <p>{`photo: ${plural(player.reports.photo, 'report')} / username: ${plural(player.reports.username, 'report')}`}</p>
      <p className="soft">{`Last report: ${lastReport(player.lastReportAt)}`}</p>
      <p className="soft">{`Account age: ${age(player.createdAt, now)}`}</p>
      <div className="row wrap">
        {player.photoHidden && (
          <button type="button" className="btn btn-outline" disabled={busy} aria-label={`Restore photo of ${name}`} onClick={() => props.onRestore('photo')}>
            Restore photo
          </button>
        )}
        {player.usernameHidden && (
          <button type="button" className="btn btn-outline" disabled={busy} aria-label={`Restore username of ${name}`} onClick={() => props.onRestore('username')}>
            Restore username
          </button>
        )}
        <button type="button" className="btn btn-outline btn-danger" disabled={busy} aria-label={`Remove account of ${name}`} onClick={props.onRemove}>
          Remove account
        </button>
      </div>
    </li>
  )
}

/** `#/admin`: reported players the server has hidden. Only the owner gets past `whoami`. */
export function AdminScreen() {
  const { admin, now } = useServices()
  const { busy, run } = useAction()
  const [state, setState] = useState<'loading' | 'denied' | 'ready' | 'failed'>('loading')
  const [players, setPlayers] = useState<FlaggedPlayer[]>([])
  const [message, setMessage] = useState<string | null>(null)
  const [removing, setRemoving] = useState<FlaggedPlayer | null>(null)

  /** Shows why a call failed; returns true when the answer is "not allowed" (the page then shows that instead). */
  const fail = useCallback((e: unknown): boolean => {
    if (e instanceof AdminError && e.code === 'NOT_ADMIN') {
      setState('denied')
      return true
    }
    setMessage(adminMessage(e))
    return false
  }, [])

  const load = useCallback(async () => {
    setState('loading')
    setMessage(null)
    try {
      if (!(await admin.whoami())) {
        setState('denied')
        return
      }
      setPlayers(await admin.flagged())
      setState('ready')
    } catch (e) {
      if (!fail(e)) setState('failed')
    }
  }, [admin, fail])

  useEffect(() => {
    void load()
  }, [load])

  /**
   * Runs one admin call on [p] behind the busy guard. A failure leaves the row and shows the reason, except when the
   * account is already gone (a stale list, or a second remove): then its row goes too.
   */
  const act = (p: FlaggedPlayer, call: () => Promise<void>, apply: () => void) => {
    setMessage(null)
    void run(async () => {
      try {
        await call()
      } catch (e) {
        fail(e)
        if (e instanceof AdminError && e.code === 'UNKNOWN_USER') setPlayers((list) => list.filter((q) => q.user !== p.user))
        return
      }
      apply()
    })
  }

  const restore = (p: FlaggedPlayer, what: Hideable) =>
    act(
      p,
      () => admin.restore(p.user, what),
      () =>
        setPlayers((list) =>
          list.flatMap((q) => {
            if (q.user !== p.user) return [q]
            const next = { ...q, photoHidden: what === 'photo' ? false : q.photoHidden, usernameHidden: what === 'username' ? false : q.usernameHidden }
            return next.photoHidden || next.usernameHidden ? [next] : []
          }),
        ),
    )

  const remove = (p: FlaggedPlayer) =>
    act(
      p,
      () => admin.remove(p.user),
      () => setPlayers((list) => list.filter((q) => q.user !== p.user)),
    )

  if (state === 'denied') {
    return (
      <main className="screen">
        <h1>Not allowed</h1>
        <p>You are not allowed to see this page.</p>
      </main>
    )
  }

  let body
  if (state === 'loading') body = <p role="status" className="center soft">Loading…</p>
  else if (state === 'failed') {
    body = <button type="button" className="btn" onClick={() => void load()}>Try again</button>
  } else if (players.length === 0) body = <p className="center soft">Nothing to review.</p>
  else {
    body = (
      <ul className="admin-list">
        {players.map((p) => (
          <PlayerRow
            key={p.user}
            player={p}
            now={now()}
            busy={busy}
            onRestore={(what) => restore(p, what)}
            onRemove={() => setRemoving(p)}
          />
        ))}
      </ul>
    )
  }

  return (
    <main className="screen">
      <h1>Reported players</h1>
      {message && <p role="alert" className="error-text">{message}</p>}
      {body}
      {removing && (
        <ConfirmDialog
          title="Remove this account?"
          body="This deletes the photo and the account and cannot be undone."
          confirmLabel="Remove"
          danger
          busy={busy}
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            const target = removing
            setRemoving(null)
            remove(target)
          }}
        />
      )}
    </main>
  )
}
