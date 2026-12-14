import { useState } from 'react'

/** The "Delete account" button and its confirmation. Nothing is deleted until the player confirms. */
export function DeleteAccount({ busy, onConfirm }: { busy: boolean; onConfirm: () => void }) {
  const [confirming, setConfirming] = useState(false)
  return (
    <>
      <button type="button" className="btn btn-outline btn-danger" disabled={busy} onClick={() => setConfirming(true)}>
        Delete account
      </button>
      {confirming && (
        <div className="scrim" onKeyDown={(e) => e.key === 'Escape' && setConfirming(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="delete-title" className="dialog">
            <h2 id="delete-title">Delete your account?</h2>
            <p>This removes your profile, scores and photo. It cannot be undone.</p>
            <div className="row">
              <button type="button" className="btn btn-outline" autoFocus onClick={() => setConfirming(false)}>Cancel</button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  setConfirming(false)
                  onConfirm()
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
