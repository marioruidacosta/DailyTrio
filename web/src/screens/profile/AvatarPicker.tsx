import { Link, useNavigate } from 'react-router-dom'
import { BUILTIN_AVATARS } from '../../core/avatars'
import { Avatar } from '../../ui/Avatar'
import type { ProfileModel } from './useProfile'
import './profile.css'

/** The 24 built-in avatars, and the way into the photo avatar. */
export function AvatarPicker({ model }: { model: ProfileModel }) {
  const navigate = useNavigate()
  const current = model.profile?.avatarBuiltin
  async function choose(id: number) {
    if (await model.chooseAvatar(id)) navigate('/profile')
  }
  return (
    <main className="screen">
      <header className="back-header">
        <Link to="/profile" className="back-link">Back</Link>
        <h1>Choose an avatar</h1>
      </header>
      {model.message && <p role="alert" className="error-text">{model.message}</p>}
      <Link to="/profile/photo" className="btn btn-outline btn-block" aria-disabled={model.busy}>Use a photo</Link>
      <div role="radiogroup" aria-label="Choose an avatar" className="avatar-grid">
        {BUILTIN_AVATARS.map((spec) => (
          <button
            key={spec.id}
            type="button"
            role="radio"
            aria-checked={spec.id === current}
            aria-label={`Avatar ${spec.id}`}
            className="avatar-option"
            disabled={model.busy}
            onClick={() => void choose(spec.id)}
          >
            <Avatar spec={spec} size={72} label={`Avatar ${spec.id}`} />
          </button>
        ))}
      </div>
    </main>
  )
}
