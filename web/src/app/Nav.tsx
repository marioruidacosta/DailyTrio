import { NavLink } from 'react-router-dom'

const ITEMS = [
  { to: '/today', label: 'Today' },
  { to: '/board', label: 'Board' },
  { to: '/profile', label: 'Profile' },
  { to: '/about', label: 'About' },
]

/** The bottom bar. */
export function Nav() {
  return (
    <nav className="nav" aria-label="Main">
      {ITEMS.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  )
}
