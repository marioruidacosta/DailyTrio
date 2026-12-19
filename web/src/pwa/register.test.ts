import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { registerServiceWorker, reloadIfUpdatePending, startServiceWorker, updatePending } from './register'

function setup(controller: unknown = {}) {
  const update = vi.fn().mockResolvedValue(undefined)
  const sw = Object.assign(new EventTarget(), {
    controller,
    register: vi.fn().mockResolvedValue({ update }),
  })
  const reload = vi.fn()
  startServiceWorker(sw, document, reload, '/DailyTrio/app/sw.js', '/DailyTrio/app/')
  return { sw, update, reload }
}

function show(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
})

describe('startServiceWorker', () => {
  it('registers with the app scope', async () => {
    const { sw } = setup()
    expect(sw.register).toHaveBeenCalledWith('/DailyTrio/app/sw.js', { scope: '/DailyTrio/app/' })
  })

  it('asks for an update whenever the page becomes visible', async () => {
    const { update } = setup()
    await Promise.resolve()
    show('hidden')
    expect(update).not.toHaveBeenCalled()
    show('visible')
    expect(update).toHaveBeenCalledTimes(1)
  })

  it('reloads after a controller change only on the next visible transition', async () => {
    const { sw, reload } = setup()
    await Promise.resolve()
    sw.dispatchEvent(new Event('controllerchange'))
    expect(reload).not.toHaveBeenCalled()
    show('hidden')
    expect(reload).not.toHaveBeenCalled()
    show('visible')
    expect(reload).toHaveBeenCalledTimes(1)
    show('hidden')
    show('visible')
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('does not reload when the first worker claims a fresh visit', () => {
    const { sw, reload } = setup(null)
    sw.dispatchEvent(new Event('controllerchange'))
    show('hidden')
    show('visible')
    expect(reload).not.toHaveBeenCalled()
  })

  it('swallows a registration error', async () => {
    const sw = Object.assign(new EventTarget(), { controller: null, register: vi.fn().mockRejectedValue(new Error('no')) })
    expect(() => startServiceWorker(sw, document, vi.fn(), 'sw.js', '/')).not.toThrow()
    await Promise.resolve()
  })

  it('reloads after an update that follows the first worker of a fresh page', async () => {
    // The first launch of the Home Screen app: no controller, the first worker claims it, a later deploy replaces it.
    const { sw, reload } = setup(null)
    await Promise.resolve()
    sw.dispatchEvent(new Event('controllerchange'))
    show('hidden')
    show('visible')
    expect(reload).not.toHaveBeenCalled()
    sw.dispatchEvent(new Event('controllerchange'))
    show('hidden')
    show('visible')
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('says an update is pending until the page reloads, and reloads at once for a failed lazy chunk', () => {
    const { sw, reload } = setup(null)
    sw.dispatchEvent(new Event('controllerchange'))
    expect(updatePending()).toBe(false)
    expect(reloadIfUpdatePending()).toBe(false)
    sw.dispatchEvent(new Event('controllerchange'))
    expect(updatePending()).toBe(true)
    expect(reloadIfUpdatePending()).toBe(true)
    expect(reload).toHaveBeenCalledTimes(1)
  })
})

describe('registerServiceWorker', () => {
  const register = vi.fn().mockReturnValue(new Promise(() => undefined))

  beforeEach(() => {
    register.mockClear()
    Object.defineProperty(navigator, 'serviceWorker', {
      value: Object.assign(new EventTarget(), { controller: null, register }),
      configurable: true,
    })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    Reflect.deleteProperty(navigator, 'serviceWorker')
    Reflect.deleteProperty(document, 'readyState')
  })

  it('does nothing outside a production build', () => {
    registerServiceWorker()
    expect(register).not.toHaveBeenCalled()
  })

  it('registers at once when the page has already loaded', () => {
    vi.stubEnv('PROD', true)
    registerServiceWorker()
    expect(register).toHaveBeenCalledWith(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
  })

  it('waits for the load event while the page is still loading', () => {
    vi.stubEnv('PROD', true)
    Object.defineProperty(document, 'readyState', { value: 'loading', configurable: true })
    registerServiceWorker()
    expect(register).not.toHaveBeenCalled()
    window.dispatchEvent(new Event('load'))
    expect(register).toHaveBeenCalledTimes(1)
  })

  it('does nothing in a browser without service workers', () => {
    vi.stubEnv('PROD', true)
    Reflect.deleteProperty(navigator, 'serviceWorker')
    expect(() => registerServiceWorker()).not.toThrow()
    expect(register).not.toHaveBeenCalled()
  })
})
