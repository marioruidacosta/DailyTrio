import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { BoardRow, ReportWhat } from '../../api/types'
import { ErrorBanner } from '../../app/ErrorBanner'
import { useAction } from '../../app/useAction'
import { useServices } from '../../app/servicesContext'
import { BUILTIN_AVATARS, photoUrl } from '../../core/avatars'
import { Avatar } from '../../ui/Avatar'
import { canModerate, gapBefore, PLACE_LABELS, PODIUM_SIZES, splitPodium } from './boardLayout'
import './board.css'
import { useBoard } from './useBoard'
import type { BoardTab } from './useBoard'

const REPORTED = "Thanks — we'll look at it"
const FAILED = 'That did not work. Nothing was changed.'
const NOTICE_MS = 5_000

const photoOf = (row: BoardRow) =>
  row.photoUrl ? photoUrl((import.meta.env.VITE_SUPABASE_URL ?? '').trim(), row.photoUrl) : null

function RingedAvatar({ row, size, label, ring }: { row: BoardRow; size: number; label: string; ring?: number }) {
  return (
    <span className={`rank-ring${ring ? ` rank-ring-${ring}` : ''}`}>
      <Avatar spec={BUILTIN_AVATARS.find((a) => a.id === row.avatarBuiltin)} photoUrl={photoOf(row)} size={size} label={label} />
    </span>
  )
}

/** The ring colour follows the rank (not the position), so tied players share it. */
const ringFor = (row: BoardRow) => (row.rank >= 1 && row.rank <= 3 ? row.rank : undefined)

function RowMenu({ row, onReport, onBlock }: { row: BoardRow; onReport: (what: ReportWhat) => void; onBlock: () => void }) {
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: Event) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])
  const pick = (action: () => void) => () => {
    setOpen(false)
    action()
  }
  return (
    <div className="menu-wrap" ref={wrap} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <button type="button" className="menu-button" aria-haspopup="menu" aria-expanded={open}
        aria-label={`More options for ${row.username}`} onClick={() => setOpen((o) => !o)}>
        ⋮
      </button>
      {open && (
        <div role="menu" className="menu">
          {row.photoUrl && (
            <button type="button" role="menuitem" className="menu-item" onClick={pick(() => onReport('photo'))}>Report photo</button>
          )}
          <button type="button" role="menuitem" className="menu-item" onClick={pick(() => onReport('username'))}>Report username</button>
          <button type="button" role="menuitem" className="menu-item" onClick={pick(onBlock)}>Block</button>
        </div>
      )}
    </div>
  )
}

interface Moderation {
  signedIn: boolean
  report: (row: BoardRow, what: ReportWhat) => void
  block: (row: BoardRow) => void
}

function Podium({ podium, mod }: { podium: BoardRow[]; mod: Moderation }) {
  return (
    <ul className="podium board-list" aria-label="Podium">
      {podium.map((row, i) => {
        const place = PLACE_LABELS[Math.min(Math.max(row.rank, 1), 3) - 1]
        return (
          <li key={row.userId} className={`podium-place${row.isMe ? ' me' : ''}`}>
            <RingedAvatar row={row} size={PODIUM_SIZES[i]} ring={ringFor(row)} label={row.isMe ? `${place}, you` : place} />
            <span className="podium-name name">{row.username}</span>
            <strong>{`${row.score} pts`}</strong>
            {row.streak > 0 && <span className="small">{`🔥 ${row.streak}`}</span>}
            {canModerate(mod.signedIn, row) ? (
              <RowMenu row={row} onReport={(what) => mod.report(row, what)} onBlock={() => mod.block(row)} />
            ) : (
              <span className="podium-spacer" />
            )}
          </li>
        )
      })}
    </ul>
  )
}

function BoardRowItem({ row, mod }: { row: BoardRow; mod: Moderation }) {
  return (
    <li className={`board-row${row.isMe ? ' me' : ''}`}>
      <span className="board-rank">{row.rank}</span>
      <RingedAvatar row={row} size={40} ring={ringFor(row)} label={`${row.username}'s avatar`} />
      <span className="board-name">
        <span className="name">{row.username}</span>
        {row.streak > 0 && <span className="small">{`🔥 ${row.streak}`}</span>}
      </span>
      <strong>{`${row.score} pts`}</strong>
      {canModerate(mod.signedIn, row) ? (
        <RowMenu row={row} onReport={(what) => mod.report(row, what)} onBlock={() => mod.block(row)} />
      ) : (
        <span className="podium-spacer" style={{ width: 44 }} />
      )}
    </li>
  )
}

export function BoardScreen() {
  const { account } = useServices()
  const board = useBoard()
  const { run } = useAction()
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  async function moderate(action: () => Promise<void>, done: () => void) {
    setNotice(null)
    const result = await run(async () => {
      try {
        await action()
        return 'ok'
      } catch {
        return 'failed'
      }
    })
    if (result === 'ok') done()
    else if (result === 'failed') setNotice(FAILED)
  }

  const mod: Moderation = {
    signedIn: board.signedIn,
    report: (row, what) => void moderate(() => account.report(row.userId, what), () => setNotice(REPORTED)),
    // The server hides blocked players, so the board is fetched again instead of filtering here.
    block: (row) => void moderate(() => account.block(row.userId), () => void board.reload()),
  }

  const { podium, rest } = splitPodium(board.rows)
  const tabs: Array<[BoardTab, string]> = [['today', 'Today'], ['all_time', 'All time']]
  return (
    <main className="screen">
      <h1>Board</h1>
      <div role="tablist" aria-label="Board" className="tabs">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" className="tab" aria-selected={board.tab === id} onClick={() => board.selectTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {!board.signedIn && (
        <Link to="/profile" className="strong">Sign in to appear here</Link>
      )}
      {board.error && <ErrorBanner error={board.error} onRetry={() => void board.reload()} />}
      {!board.error && board.loading && board.rows.length === 0 && <p role="status" className="center soft">Loading…</p>}
      {!board.error && !board.loading && board.rows.length === 0 && <p>Nobody is on the board yet.</p>}
      {board.rows.length > 0 && (
        <>
          <Podium podium={podium} mod={mod} />
          {rest.length > 0 && (
            <ul className="board-list" aria-label="Ranking">
              {rest.map((row, i) => (
                <FragmentRow key={row.userId} gap={gapBefore(board.rows, i + 3)} row={row} mod={mod} />
              ))}
            </ul>
          )}
        </>
      )}
      {notice && <p role="status" className="toast">{notice}</p>}
    </main>
  )
}

function FragmentRow({ gap, row, mod }: { gap: boolean; row: BoardRow; mod: Moderation }) {
  return (
    <>
      {gap && <li className="board-gap" aria-hidden="true">⋮</li>}
      <BoardRowItem row={row} mod={mod} />
    </>
  )
}
