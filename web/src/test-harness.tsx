import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import type { PlayApi } from './api/play'
import type { AccountApi } from './api/account'
import { ServicesProvider } from './app/services'
import type { AdminApi } from './api/admin'
import { fakeAccount, fakeAdmin } from './test-fakes'

export function Harness({
  play, account = fakeAccount(), admin = fakeAdmin(), now = () => new Date('2026-12-14T20:00:00Z'), route = '/today', children,
}: {
  play: PlayApi
  account?: AccountApi
  admin?: AdminApi
  now?: () => Date
  route?: string
  children: ReactNode
}) {
  return (
    <ServicesProvider services={{ play, account, admin, now }}>
      <MemoryRouter initialEntries={[route]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{children}</MemoryRouter>
    </ServicesProvider>
  )
}
