import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AccountException } from '../../api/account'
import type { AccountApi } from '../../api/account'
import type { SessionState } from '../../api/types'
import { fakePlay } from '../../test-fakes'
import { Harness } from '../../test-harness'
import { BoardScreen } from '../board/BoardScreen'
import { ProfileRoutes } from '../profile/ProfileRoutes'
import { loadImage } from './imageLoad'
import { checkNudity } from './nudity'
import { PhotoScreen } from './PhotoScreen'
import { prepPhoto } from './prepPhoto'

// Counts what the two big libraries cost: a factory runs the first time its module is imported.
const libs = vi.hoisted(() => ({ nsfwImported: 0, tfImported: 0, load: vi.fn() }))

vi.mock('nsfwjs/core', () => {
  libs.nsfwImported++
  return { load: libs.load }
})
vi.mock('@tensorflow/tfjs', () => {
  libs.tfImported++
  return { ready: () => Promise.resolve() }
})
vi.mock('./imageLoad', () => ({ loadImage: vi.fn() }))
vi.mock('./prepPhoto', async (original) => ({
  ...(await original<typeof import('./prepPhoto')>()),
  prepPhoto: vi.fn(),
}))
vi.mock('./nudity', async (original) => ({
  ...(await original<typeof import('./nudity')>()),
  checkNudity: vi.fn(),
}))

const IN: SessionState = { userId: 'me', isAnonymous: false, email: 'me@example.com' }
const JPEG = new Blob([new Uint8Array(1000)], { type: 'image/jpeg' })
const FAKE_IMAGE = { naturalWidth: 800, naturalHeight: 600 } as HTMLImageElement

function account(over: Record<string, unknown> = {}) {
  return {
    onSession: (l: (s: SessionState) => void) => {
      l(IN)
      return () => {}
    },
    myProfile: vi.fn().mockResolvedValue(null),
    myStats: vi.fn().mockResolvedValue(null),
    ensureSession: vi.fn().mockResolvedValue(undefined),
    boardToday: vi.fn().mockResolvedValue([]),
    uploadPhoto: vi.fn().mockResolvedValue({}),
    ...over,
  } as unknown as AccountApi & { uploadPhoto: ReturnType<typeof vi.fn> }
}

function renderPhoto(acc = account()) {
  const onUploaded = vi.fn()
  const view = render(
    <Harness play={fakePlay([])} account={acc} route="/profile/photo">
      <PhotoScreen currentBuiltin={5} onBack={() => {}} onUploaded={onUploaded} />
    </Harness>,
  )
  return { acc, onUploaded, ...view }
}

async function choose() {
  const input = screen.getByTestId('photo-file')
  fireEvent.change(input, { target: { files: [new File(['x'], 'me.jpg', { type: 'image/jpeg' })] } })
  await screen.findByLabelText('Zoom')
}

describe('PhotoScreen', () => {
  beforeEach(() => {
    vi.mocked(loadImage).mockReset().mockResolvedValue(FAKE_IMAGE)
    vi.mocked(prepPhoto).mockReset().mockResolvedValue(JPEG)
    vi.mocked(checkNudity).mockReset().mockResolvedValue({ neutral: 0.9, porn: 0.01 })
    URL.createObjectURL = vi.fn(() => 'blob:preview')
    URL.revokeObjectURL = vi.fn()
  })

  // This must stay the first test: the library mocks count imports for the whole file.
  it('the model is not loaded until the photo screen opens', async () => {
    libs.load.mockResolvedValue({ classify: vi.fn().mockResolvedValue([]) })
    const acc = account()
    const board = render(
      <Harness play={fakePlay([])} account={acc} route="/board">
        <BoardScreen />
      </Harness>,
    )
    await screen.findByText('Nobody is on the board yet.')
    board.unmount()
    const profile = render(
      <Harness play={fakePlay([])} account={acc} route="/profile">
        <Routes>
          <Route path="/profile/*" element={<ProfileRoutes />} />
        </Routes>
      </Harness>,
    )
    await screen.findByLabelText('Username')
    profile.unmount()
    expect(libs.nsfwImported).toBe(0)
    expect(libs.tfImported).toBe(0)
    expect(libs.load).not.toHaveBeenCalled()

    renderPhoto()
    await waitFor(() => expect(libs.load).toHaveBeenCalledTimes(1))
    expect(libs.load).toHaveBeenCalledWith('/DailyTrio/app/nsfw/', { size: 224 })
    expect(libs.nsfwImported).toBe(1)
    expect(libs.tfImported).toBe(1)
  })

  it('a refused photo is not uploaded', async () => {
    vi.mocked(checkNudity).mockResolvedValue({ porn: 0.4, hentai: 0.1 })
    const { acc, onUploaded } = renderPhoto()
    await choose()
    fireEvent.click(screen.getByRole('button', { name: 'Use this photo' }))
    expect(await screen.findByText("This photo can't be used")).toBeInTheDocument()
    expect(acc.uploadPhoto).not.toHaveBeenCalled()
    expect(onUploaded).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Use this photo' })).toBeEnabled()
  })

  it('uploads a photo that passes the check and leaves', async () => {
    const { acc, onUploaded } = renderPhoto()
    await choose()
    fireEvent.click(screen.getByRole('button', { name: 'Use this photo' }))
    await waitFor(() => expect(onUploaded).toHaveBeenCalledTimes(1))
    expect(acc.uploadPhoto).toHaveBeenCalledWith(JPEG)
    expect(checkNudity).toHaveBeenCalledTimes(1)
  })

  it('crops what the sliders show', async () => {
    renderPhoto()
    await choose()
    fireEvent.change(screen.getByLabelText('Zoom'), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Use this photo' }))
    await waitFor(() => expect(prepPhoto).toHaveBeenCalled())
    expect(vi.mocked(prepPhoto).mock.calls[0][1]).toEqual({ x: 250, y: 150, size: 300 })
  })

  it('needs a photo before it can be used', () => {
    renderPhoto()
    expect(screen.getByRole('button', { name: 'Use this photo' })).toBeDisabled()
    expect(screen.getByRole('img', { name: 'Your chosen photo' })).toBeInTheDocument()
    expect(screen.getByText(/checked on this phone first/)).toBeInTheDocument()
  })

  it('says so when the check cannot run, and uploads nothing', async () => {
    vi.mocked(checkNudity).mockRejectedValue(new Error('no model'))
    const { acc } = renderPhoto()
    await choose()
    fireEvent.click(screen.getByRole('button', { name: 'Use this photo' }))
    expect(await screen.findByText("Couldn't check this photo — try again")).toBeInTheDocument()
    expect(acc.uploadPhoto).not.toHaveBeenCalled()
  })

  it('says so when the photo is too large', async () => {
    vi.mocked(prepPhoto).mockRejectedValue(new Error('photo too large'))
    const { acc } = renderPhoto()
    await choose()
    fireEvent.click(screen.getByRole('button', { name: 'Use this photo' }))
    expect(await screen.findByText('This photo is too large to use. Choose another one.')).toBeInTheDocument()
    expect(checkNudity).not.toHaveBeenCalled()
    expect(acc.uploadPhoto).not.toHaveBeenCalled()
  })

  it('says so when the picture cannot be opened', async () => {
    vi.mocked(loadImage).mockRejectedValue(new Error('bad'))
    renderPhoto()
    fireEvent.change(screen.getByTestId('photo-file'), { target: { files: [new File(['x'], 'me.jpg')] } })
    expect(await screen.findByText("Couldn't open this photo. Choose another one.")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Use this photo' })).toBeDisabled()
  })

  it('keeps the photo and shows the reason when the upload fails', async () => {
    const acc = account({ uploadPhoto: vi.fn().mockRejectedValue(new AccountException('NETWORK')) })
    const { onUploaded } = renderPhoto(acc)
    await choose()
    fireEvent.click(screen.getByRole('button', { name: 'Use this photo' }))
    expect(await screen.findByText('No connection. Check your network and try again.')).toBeInTheDocument()
    expect(onUploaded).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Zoom')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Use this photo' })).toBeEnabled()
  })

  it('ignores a second tap while the photo is being checked', async () => {
    let finish: (s: Record<string, number>) => void = () => {}
    vi.mocked(checkNudity).mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const { acc, onUploaded } = renderPhoto()
    await choose()
    const use = screen.getByRole('button', { name: 'Use this photo' })
    fireEvent.click(use)
    fireEvent.click(use)
    finish({ neutral: 1 })
    await waitFor(() => expect(onUploaded).toHaveBeenCalledTimes(1))
    expect(acc.uploadPhoto).toHaveBeenCalledTimes(1)
    expect(prepPhoto).toHaveBeenCalledTimes(1)
  })
})

describe('checkNudity', () => {
  it('names the scores like the Android model and loads the model once', async () => {
    const classify = vi.fn().mockResolvedValue([
      { className: 'Neutral', probability: 0.2 },
      { className: 'Porn', probability: 0.5 },
      { className: 'Drawing', probability: 0.1 },
      { className: 'Hentai', probability: 0.15 },
      { className: 'Sexy', probability: 0.05 },
    ])
    libs.load.mockReset().mockResolvedValue({ classify })
    // A fresh copy of the module, because the real one caches its model for the page's life.
    vi.resetModules()
    const real = await vi.importActual<typeof import('./nudity')>('./nudity')
    const first = await real.checkNudity(FAKE_IMAGE)
    await real.checkNudity(FAKE_IMAGE)
    expect(first).toEqual({ drawings: 0.1, hentai: 0.15, neutral: 0.2, porn: 0.5, sexy: 0.05 })
    expect(libs.load).toHaveBeenCalledTimes(1)
    expect(classify).toHaveBeenCalledWith(FAKE_IMAGE, 5)
  })
})

describe('photo route', () => {
  it('the photo route waits for the session before it opens the photo screen', async () => {
    let emit: (s: SessionState) => void = () => {}
    const acc = account({
      onSession: (l: (s: SessionState) => void) => {
        emit = l
        return () => {}
      },
    })
    render(
      <Harness play={fakePlay([])} account={acc} route="/profile/photo">
        <Routes>
          <Route path="/profile/*" element={<ProfileRoutes />} />
        </Routes>
      </Harness>,
    )
    await Promise.resolve()
    expect(screen.queryByRole('heading', { name: 'Use a photo' })).not.toBeInTheDocument()
    act(() => emit(IN))
    expect(await screen.findByRole('heading', { name: 'Use a photo' })).toBeInTheDocument()
  })
})
