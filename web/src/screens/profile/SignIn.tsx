import type { FormEvent } from 'react'
import type { ProfileModel } from './useProfile'

export const TERMS_URL = 'https://marioruidacosta.github.io/DailyTrio/terms.html'

/** Step 1: email and terms. Step 2 (after a code was sent): the code from the email (6 to 10 digits). */
export function SignIn({ model }: { model: ProfileModel }) {
  const sending = model.codeMode === null
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (sending) void model.sendCode()
    else void model.verifyCode()
  }
  return (
    <form className="screen-section" onSubmit={submit} noValidate>
      <h1>Sign in to join the leaderboard</h1>
      <p className="soft">We email you a sign-in code. If this is a new email, today's progress stays with you.</p>
      <label className="field-label" htmlFor="sign-in-email">Email</label>
      <input
        id="sign-in-email"
        className="field"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        value={model.email}
        disabled={!sending}
        onChange={(e) => model.setEmail(e.target.value)}
      />
      {sending ? (
        <>
          <label className="check-row">
            <input type="checkbox" checked={model.terms} onChange={(e) => model.setTerms(e.target.checked)} />
            I accept the Terms
          </label>
          <a href={TERMS_URL} target="_blank" rel="noopener noreferrer">Read the Terms</a>
          {model.message && <p role="alert" className="error-text">{model.message}</p>}
          <button type="submit" className="btn btn-block" disabled={!model.canSendCode}>Send code</button>
        </>
      ) : (
        <>
          <p>{`We sent a code to ${model.email.trim()}.`}</p>
          <label className="field-label" htmlFor="sign-in-code">Code from the email</label>
          <input
            id="sign-in-code"
            className="field"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={model.code}
            onChange={(e) => model.setCode(e.target.value)}
          />
          {model.message && <p role="alert" className="error-text">{model.message}</p>}
          <button type="submit" className="btn btn-block" disabled={!model.canVerify}>Verify</button>
          <div className="row wrap">
            <button type="button" className="btn btn-outline" disabled={!model.canSendCode} onClick={() => void model.sendCode()}>
              Send a new code
            </button>
            <button type="button" className="btn btn-outline" disabled={model.busy} onClick={model.changeEmail}>
              Change email
            </button>
          </div>
        </>
      )}
    </form>
  )
}
