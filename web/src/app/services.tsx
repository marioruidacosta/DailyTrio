import type { ReactNode } from 'react'
import { ServicesContext } from './servicesContext'
import type { Services } from './servicesContext'

export function ServicesProvider({ services, children }: { services: Services; children: ReactNode }) {
  return <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>
}
