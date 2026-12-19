import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import type { ProfileModel } from './useProfile'
import './profile.css'

export function BlockedList({ model }: { model: ProfileModel }) {
  const { loadBlocked } = model
  useEffect(() => {
    void loadBlocked()
  }, [loadBlocked])
  return (
    <main className="screen">
      <header className="back-header">
        <Link to="/profile" className="back-link">Back</Link>
        <h1>Blocked players</h1>
      </header>
      {model.message && <p role="alert" className="error-text">{model.message}</p>}
      {model.blockedError && (
        <>
          <p role="alert" className="error-text">{model.blockedError}</p>
          <button type="button" className="btn" onClick={() => void loadBlocked()}>Try again</button>
        </>
      )}
      {!model.blockedError && !model.blockedLoaded && <p role="status" className="soft">Loading…</p>}
      {model.blockedLoaded && model.blocked.length === 0 && <p>You have not blocked anyone.</p>}
      <ul className="plain-list">
        {model.blocked.map((player) => (
          <li key={player.userId} className="blocked-row">
            <span>{player.username}</span>
            <button type="button" className="btn btn-outline" disabled={model.busy} onClick={() => void model.unblock(player.userId)}>
              Unblock
            </button>
          </li>
        ))}
      </ul>
    </main>
  )
}
