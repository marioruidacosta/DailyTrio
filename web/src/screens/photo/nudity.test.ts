import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ ready: vi.fn(), reloadIfUpdatePending: vi.fn() }))

vi.mock('@tensorflow/tfjs', () => ({ ready: mocks.ready }))
vi.mock('nsfwjs/core', () => ({ load: vi.fn().mockResolvedValue({ classify: vi.fn().mockResolvedValue([]) }) }))
vi.mock('../../pwa/register', () => ({ reloadIfUpdatePending: mocks.reloadIfUpdatePending }))

import { checkNudity } from './nudity'

const IMG = {} as HTMLImageElement

beforeEach(() => {
  mocks.ready.mockReset()
  mocks.reloadIfUpdatePending.mockReset()
})

describe('nudity model load', () => {
  it('a failed load asks for the pending-update reload and still reports the failure', async () => {
    mocks.ready.mockRejectedValueOnce(new Error('Failed to fetch dynamically imported module'))
    await expect(checkNudity(IMG)).rejects.toThrow('Failed to fetch')
    expect(mocks.reloadIfUpdatePending).toHaveBeenCalledTimes(1)
  })

  it('a good load never reloads', async () => {
    mocks.ready.mockResolvedValue(undefined)
    await expect(checkNudity(IMG)).resolves.toEqual({})
    expect(mocks.reloadIfUpdatePending).not.toHaveBeenCalled()
  })
})
