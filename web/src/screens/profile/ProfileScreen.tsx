import { Link } from 'react-router-dom'
import type { MyStats } from '../../api/types'
import { BUILTIN_AVATARS, avatarPublicPath, photoUrl } from '../../core/avatars'
import { Avatar } from '../../ui/Avatar'
import { DeleteAccount } from './DeleteAccount'
import { SignIn } from './SignIn'
import { UsernameForm } from './UsernameForm'
import type { ProfileModel } from './useProfile'
import './profile.css'

const DASH = '—'

function Stats({ stats }: { stats: MyStats }) {
  return (
    <section className="stats" aria-labelledby="stats-title">
      <h2 id="stats-title">Your stats</h2>
      <p>{`Today: ${stats.todayScore ?? DASH} pts`}</p>
      <p>{`Total: ${stats.total} pts`}</p>
      <p>{`Streak: ${stats.currentStreak} days (best ${stats.bestStreak})`}</p>
      <p>{`Rank today: ${stats.todayRank ?? DASH}`}</p>
      <p>{`Rank all time: ${stats.allTimeRank ?? DASH}`}</p>
    </section>
  )
}

function ProfileContent({ model }: { model: ProfileModel }) {
  const profile = model.profile!
  const photo = profile.photoPath
    ? photoUrl((import.meta.env.VITE_SUPABASE_URL ?? '').trim(), avatarPublicPath(profile.photoPath, profile.photoSetAt))
    : null
  return (
    <>
      <div className="profile-head">
        <Avatar
          spec={BUILTIN_AVATARS.find((a) => a.id === profile.avatarBuiltin)}
          photoUrl={photo}
          size={72}
          label={`${profile.username}'s avatar`}
        />
        <div>
          <h1 className="profile-name">{profile.username}</h1>
          {model.session?.email && <p className="soft">{model.session.email}</p>}
        </div>
        <button type="button" className="icon-button" aria-label="Change username" disabled={model.busy} onClick={model.startRename}>
          ✎
        </button>
      </div>
      {model.stats && <Stats stats={model.stats} />}
      {model.message && <p role="alert" className="error-text">{model.message}</p>}
      <Link to="/profile/avatar" className="btn btn-outline btn-block">Change avatar</Link>
      <Link to="/profile/blocked" className="btn btn-outline btn-block">Blocked players</Link>
      <button type="button" className="btn btn-outline btn-block" disabled={model.busy} onClick={() => void model.signOut()}>
        Sign out
      </button>
      <DeleteAccount busy={model.busy} onConfirm={() => void model.deleteAccount()} />
    </>
  )
}

/** Signed out: sign-in. Signed in without a username: the username step. Otherwise the profile. */
export function ProfileScreen({ model }: { model: ProfileModel }) {
  let body
  if (!model.signedIn) body = <SignIn model={model} />
  else if (model.needsUsername) body = <UsernameForm model={model} />
  else if (model.renaming) body = <UsernameForm model={model} onCancel={model.cancelRename} />
  else if (!model.profileLoaded) {
    body = model.loadError ? (
      <>
        <p role="alert" className="error-text">{model.loadError}</p>
        <button type="button" className="btn" onClick={() => void model.refresh()}>Try again</button>
      </>
    ) : (
      <p role="status" className="center soft">Loading…</p>
    )
  } else body = <ProfileContent model={model} />
  return (
    <main className="screen">
      {body}
      <Link to="/about" className="center">About Brainshelf</Link>
    </main>
  )
}
