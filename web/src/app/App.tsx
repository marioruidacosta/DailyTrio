import { useMemo } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AboutScreen } from '../screens/about/AboutScreen'
import { AdminScreen } from '../screens/admin/AdminScreen'
import { BoardScreen } from '../screens/board/BoardScreen'
import { ProfileRoutes } from '../screens/profile/ProfileRoutes'
import { PuzzleRoute } from '../screens/puzzle/PuzzleRoute'
import { PracticeDayScreen, PracticeScreen } from '../screens/today/PracticeScreen'
import { TodayScreen } from '../screens/today/TodayScreen'
import './app.css'
import { Nav } from './Nav'
import { ServicesProvider } from './services'
import { createProductionServices } from './servicesContext'
import type { Services } from './servicesContext'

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
          <Route path="/play/:date/:kind" element={<PuzzleRoute />} />
          <Route path="/board" element={<BoardScreen />} />
          <Route path="/profile/*" element={<ProfileRoutes />} />
          <Route path="/about" element={<AboutScreen />} />
          <Route path="/admin" element={<AdminScreen />} />
          <Route path="*" element={<Navigate to="/today" replace />} />
        </Routes>
        <Nav />
      </HashRouter>
    </ServicesProvider>
  )
}
