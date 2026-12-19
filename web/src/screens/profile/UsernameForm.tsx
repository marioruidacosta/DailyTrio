import type { FormEvent } from 'react'
import type { ProfileModel } from './useProfile'

/** Shown after sign-in while the player has no username, and to change it. The typed name stays after a refusal. */
export function UsernameForm({ model, onCancel }: { model: ProfileModel; onCancel?: () => void }) {
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (model.canClaim) void model.claimUsername()
  }
  return (
    <form className="screen-section" onSubmit={submit} noValidate>
      <h1>Choose a username</h1>
      <p className="soft">3 to 20 letters, digits or underscores. Other players see it on the board.</p>
      <label className="field-label" htmlFor="username">Username</label>
      <input
        id="username"
        className="field"
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={model.username}
        aria-invalid={model.username !== '' && !model.usernameValid}
        onChange={(e) => model.setUsername(e.target.value)}
      />
      {model.message && <p role="alert" className="error-text">{model.message}</p>}
      <button type="submit" className="btn btn-block" disabled={!model.canClaim}>Save username</button>
      {onCancel && (
        <button type="button" className="btn btn-outline" disabled={model.busy} onClick={onCancel}>Cancel</button>
      )}
    </form>
  )
}
