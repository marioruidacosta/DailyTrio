import { Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { PhotoScreen } from '../photo/PhotoScreen'
import { AvatarPicker } from './AvatarPicker'
import { BlockedList } from './BlockedList'
import { ProfileScreen } from './ProfileScreen'
import { useProfile } from './useProfile'

/** `#/profile` and its sub-screens. They share one profile state, so a change on one shows on the others. */
export function ProfileRoutes() {
  const model = useProfile()
  const navigate = useNavigate()
  // Signed out (the session is known and anonymous): only the sign-in form makes sense.
  const guard = (element: JSX.Element) => (model.session && !model.signedIn ? <Navigate to="/profile" replace /> : element)
  return (
    <Routes>
      <Route index element={<ProfileScreen model={model} />} />
      <Route path="avatar" element={guard(<AvatarPicker model={model} />)} />
      <Route path="blocked" element={guard(<BlockedList model={model} />)} />
      <Route
        path="photo"
        // Nothing until the session is known: the photo screen starts a 5 MB model download, and a signed-out
        // visitor is sent back to /profile instead.
        element={model.session === null ? null : guard(
          <PhotoScreen
            currentBuiltin={model.profile?.avatarBuiltin ?? 1}
            onBack={() => navigate('/profile/avatar')}
            onUploaded={() => {
              void model.refresh()
              navigate('/profile')
            }}
          />,
        )}
      />
      <Route path="*" element={<Navigate to="/profile" replace />} />
    </Routes>
  )
}
