import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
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
const TABS: Array<[BoardTab, string]> = [['today', 'Today'], ['all_time', 'All time']]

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

/**
 * The ⋮ menu of a row. Opening it moves focus to the first item; Up and Down move between items; Escape or a pick
 * closes it and gives focus back to ⋮. The items are disabled while another report or block runs, so a tap is
 * never dropped silently.
 */
function RowMenu({ row, busy, onReport, onBlock }: { row: BoardRow; busy: boolean; onReport: (what: ReportWhat) => void; onBlock: () => void }) {
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    const away = (e: Event) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])
  const close = () => {
    setOpen(false)
    button.current?.focus()
  }
  const pick = (action: () => void) => () => {
    close()
    action()
  }
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape' && open) {
      e.preventDefault()
      close()
      return
    }
    if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || !menu.current) return
    const items = Array.from(menu.current.querySelectorAll<HTMLElement>('[role="menuitem"]'))
    if (items.length === 0) return
    e.preventDefault()
    const at = items.indexOf(document.activeElement as HTMLElement)
    const step = e.key === 'ArrowDown' ? 1 : -1
    items[(at + step + items.length) % items.length].focus()
  }
  return (
    <div className="menu-wrap" ref={wrap} onKeyDown={onKeyDown}>
      <button ref={button} type="button" className="menu-button" aria-haspopup="menu" aria-expanded={open}
        aria-label={`More options for ${row.username}`} onClick={() => setOpen((o) => !o)}>
        ⋮
      </button>
      {open && (
        <div ref={menu} role="menu" className="menu" aria-label={`Options for ${row.username}`}>
          {row.photoUrl && (
            <button type="button" role="menuitem" className="menu-item" disabled={busy} onClick={pick(() => onReport('photo'))}>Report photo</button>
          )}
          <button type="button" role="menuitem" className="menu-item" disabled={busy} onClick={pick(() => onReport('username'))}>Report username</button>
          <button type="button" role="menuitem" className="menu-item" disabled={busy} onClick={pick(onBlock)}>Block</button>
        </div>
      )}
    </div>
  )
}

interface Moderation {
  signedIn: boolean
  busy: boolean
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
              <RowMenu row={row} busy={mod.busy} onReport={(what) => mod.report(row, what)} onBlock={() => mod.block(row)} />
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
        <RowMenu row={row} busy={mod.busy} onReport={(what) => mod.report(row, what)} onBlock={() => mod.block(row)} />
      ) : (
        <span className="podium-spacer" style={{ width: 44 }} />
      )}
    </li>
  )
}

export function BoardScreen() {
  const { account } = useServices()
  const board = useBoard()
  const { busy, run } = useAction()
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
    busy,
    report: (row, what) => void moderate(() => account.report(row.userId, what), () => setNotice(REPORTED)),
    // The server hides blocked players, so the board is fetched again instead of filtering here.
    block: (row) => void moderate(() => account.block(row.userId), () => void board.reload()),
  }

  const { podium, rest } = splitPodium(board.rows)
  // Left and Right (Home and End) move between the tabs; only the selected tab is in the Tab order.
  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = TABS.findIndex(([id]) => id === board.tab)
    const to = e.key === 'ArrowRight' ? (at + 1) % TABS.length
      : e.key === 'ArrowLeft' ? (at - 1 + TABS.length) % TABS.length
        : e.key === 'Home' ? 0
          : e.key === 'End' ? TABS.length - 1
            : -1
    if (to < 0) return
    e.preventDefault()
    board.selectTab(TABS[to][0])
    document.getElementById(`board-tab-${TABS[to][0]}`)?.focus()
  }
  return (
    <main className="screen">
      <h1>Board</h1>
      <div role="tablist" aria-label="Board" className="tabs" onKeyDown={onTabKey}>
        {TABS.map(([id, label]) => (
          <button key={id} id={`board-tab-${id}`} type="button" role="tab" className="tab" aria-selected={board.tab === id}
            aria-controls="board-panel" tabIndex={board.tab === id ? 0 : -1} onClick={() => board.selectTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {!board.signedIn && (
        <Link to="/profile" className="strong">Sign in to appear here</Link>
      )}
      <div id="board-panel" role="tabpanel" aria-labelledby={`board-tab-${board.tab}`} className="tab-panel">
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
      </div>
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
