import { beforeEach, describe, expect, it, vi } from 'vitest'
import { startServiceWorker } from './register'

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
})
