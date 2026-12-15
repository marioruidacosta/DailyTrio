import { useRef } from 'react'
import type { KeyboardEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BUILTIN_AVATARS } from '../../core/avatars'
import { Avatar } from '../../ui/Avatar'
import type { ProfileModel } from './useProfile'
import './profile.css'

const NEXT: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

/**
 * The 24 built-in avatars, and the way into the photo avatar. The grid is one radio group: only the chosen avatar
 * (or the first) is in the Tab order, and the arrow keys, Home and End move between avatars. Moving does not choose;
 * Space or Enter does, because each choice is a server call.
 */
export function AvatarPicker({ model }: { model: ProfileModel }) {
  const navigate = useNavigate()
  const current = model.profile?.avatarBuiltin
  const options = useRef<(HTMLButtonElement | null)[]>([])
  const focusable = BUILTIN_AVATARS.some((a) => a.id === current) ? current : BUILTIN_AVATARS[0].id
  async function choose(id: number) {
    if (await model.chooseAvatar(id)) navigate('/profile')
  }
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = options.current.findIndex((b) => b === document.activeElement)
    if (at < 0) return
    const last = BUILTIN_AVATARS.length - 1
    const to = e.key in NEXT ? (at + NEXT[e.key] + last + 1) % (last + 1) : e.key === 'Home' ? 0 : e.key === 'End' ? last : -1
    if (to < 0) return
    e.preventDefault()
    options.current[to]?.focus()
  }
  return (
    <main className="screen">
      <header className="back-header">
        <Link to="/profile" className="back-link">Back</Link>
        <h1>Choose an avatar</h1>
      </header>
      {model.message && <p role="alert" className="error-text">{model.message}</p>}
      <Link
        to="/profile/photo"
        className="btn btn-outline btn-block"
        aria-disabled={model.busy}
        // A link cannot be disabled: while an avatar change runs, the tap is ignored here.
        onClick={(e) => {
          if (model.busy) e.preventDefault()
        }}
      >
        Use a photo
      </Link>
      <div role="radiogroup" aria-label="Choose an avatar" className="avatar-grid" onKeyDown={onKeyDown}>
        {BUILTIN_AVATARS.map((spec, i) => (
          <button
            key={spec.id}
            ref={(el) => {
              options.current[i] = el
            }}
            type="button"
            role="radio"
            aria-checked={spec.id === current}
            aria-label={`Avatar ${spec.id}`}
            tabIndex={spec.id === focusable ? 0 : -1}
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
