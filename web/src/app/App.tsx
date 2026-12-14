import { useMemo } from 'react'
import { HashRouter, Navigate, Route, Routes, useParams } from 'react-router-dom'
import { KINDS } from '../core/kinds'
import type { Kind } from '../core/kinds'
import { PracticeDayScreen, PracticeScreen } from '../screens/today/PracticeScreen'
import { TodayScreen } from '../screens/today/TodayScreen'
import './app.css'
import { KIND_STYLE } from './kindStyle'
import { Nav } from './Nav'
import { ServicesProvider } from './services'
import { createProductionServices } from './servicesContext'
import type { Services } from './servicesContext'

function Soon({ title }: { title: string }) {
  return (
    <main className="screen">
      <h1>{title}</h1>
      <p className="soft">Coming soon.</p>
    </main>
  )
}

/** Stands in for the puzzle screens until they arrive. */
function PuzzlePlaceholder() {
  const { date, kind } = useParams()
  if (!KINDS.includes(kind as Kind)) return <Navigate to="/today" replace />
  return (
    <main className="screen">
      <h1 style={{ color: KIND_STYLE[kind as Kind].accent }}>{KIND_STYLE[kind as Kind].title}</h1>
      <p className="soft">{date}</p>
    </main>
  )
}

/** [services] are injected by tests; the site builds the real ones. */
export function App({ services }: { services?: Services }) {
  const provided = useMemo(() => services ?? createProductionServices(), [services])
  return (
    <ServicesProvider services={provided}>
      <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route path="/today" element={<TodayScreen />} />
          <Route path="/practice" element={<PracticeScreen />} />
          <Route path="/practice/:date" element={<PracticeDayScreen />} />
          <Route path="/play/:date/:kind" element={<PuzzlePlaceholder />} />
          <Route path="/board" element={<Soon title="Board" />} />
          <Route path="/profile" element={<Soon title="Profile" />} />
          <Route path="/about" element={<Soon title="About" />} />
          <Route path="/admin" element={<Soon title="Admin" />} />
          <Route path="*" element={<Navigate to="/today" replace />} />
        </Routes>
        <Nav />
      </HashRouter>
    </ServicesProvider>
  )
}
