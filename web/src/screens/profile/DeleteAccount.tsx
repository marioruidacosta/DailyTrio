import { useState } from 'react'
import { ConfirmDialog } from '../../ui/ConfirmDialog'

/** The "Delete account" button and its confirmation. Nothing is deleted until the player confirms. */
export function DeleteAccount({ busy, onConfirm }: { busy: boolean; onConfirm: () => void }) {
  const [confirming, setConfirming] = useState(false)
  return (
    <>
      <button type="button" className="btn btn-outline btn-danger" disabled={busy} onClick={() => setConfirming(true)}>
        Delete account
      </button>
      {confirming && (
        <ConfirmDialog
          title="Delete your account?"
          body="This removes your profile, scores and photo. It cannot be undone."
          confirmLabel="Delete"
          danger
          busy={busy}
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false)
            onConfirm()
          }}
        />
      )}
    </>
  )
}
