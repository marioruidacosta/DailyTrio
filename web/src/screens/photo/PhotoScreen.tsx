import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { useServices } from '../../app/servicesContext'
import { useAccountAction } from '../../app/useAccountAction'
import { BUILTIN_AVATARS } from '../../core/avatars'
import { isRefused } from '../../core/photoPolicy'
import { Avatar } from '../../ui/Avatar'
import '../profile/profile.css'
import { loadImage } from './imageLoad'
import { checkNudity, warmUpNudityModel } from './nudity'
import { cropFor, prepPhoto } from './prepPhoto'

type Problem = 'refused' | 'checkFailed' | 'unreadable' | 'tooLarge'

const PROBLEM_TEXT: Record<Problem, string> = {
  refused: "This photo can't be used",
  checkFailed: "Couldn't check this photo — try again",
  unreadable: "Couldn't open this photo. Choose another one.",
  tooLarge: 'This photo is too large to use. Choose another one.',
}

const VIEW = 200

interface Picked { file: Blob; url: string; width: number; height: number }

interface PhotoScreenProps {
  /** The built-in avatar shown until a photo is picked. */
  currentBuiltin: number
  onBack: () => void
  onUploaded: () => void
}

/** Pick a photo, frame it in a circle, check it on this device, upload it. Nothing leaves the device before the check passes. */
export function PhotoScreen({ currentBuiltin, onBack, onUploaded }: PhotoScreenProps) {
  const { account } = useServices()
  const { busy, message, run, clear } = useAccountAction()
  const fileInput = useRef<HTMLInputElement>(null)
  const [picked, setPicked] = useState<Picked | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [zoom, setZoom] = useState(1)
  const [px, setPx] = useState(0.5)
  const [py, setPy] = useState(0.5)

  // The model is big: it loads here, when the player opens this screen, and nowhere else.
  useEffect(() => warmUpNudityModel(), [])
  useEffect(() => () => { if (picked) URL.revokeObjectURL(picked.url) }, [picked])

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = '' // so the same file can be picked again
    if (!file || busy) return
    clear()
    setProblem(null)
    try {
      const image = await loadImage(file)
      setPicked({ file, url: URL.createObjectURL(file), width: image.naturalWidth, height: image.naturalHeight })
      setZoom(1)
      setPx(0.5)
      setPy(0.5)
    } catch {
      setPicked(null)
      setProblem('unreadable')
    }
  }

  async function use() {
    if (!picked) return
    const crop = cropFor(picked.width, picked.height, zoom, px, py)
    const uploaded = await run(async () => {
      setProblem(null)
      let jpeg: Blob
      try {
        jpeg = await prepPhoto(picked.file, crop)
      } catch (e) {
        const tooLarge = e instanceof Error && e.message === 'photo too large'
        if (!tooLarge) setPicked(null)
        setProblem(tooLarge ? 'tooLarge' : 'unreadable')
        return false
      }
      let scores: Record<string, number>
      try {
        scores = await checkNudity(await loadImage(jpeg))
      } catch {
        setProblem('checkFailed')
        return false
      }
      if (isRefused(scores)) {
        setProblem('refused')
        return false
      }
      await account.uploadPhoto(jpeg)
      return true
    })
    if (uploaded) onUploaded()
  }

  const crop = picked ? cropFor(picked.width, picked.height, zoom, px, py) : null
  const scale = crop ? VIEW / crop.size : 1
  const shownProblem = problem ? PROBLEM_TEXT[problem] : message
  return (
    <main className="screen">
      <header className="back-header">
        <button type="button" className="back-link back-button" disabled={busy} onClick={onBack}>Back</button>
        <h1>Use a photo</h1>
      </header>
      <div className="center">
        {picked && crop ? (
          <div
            role="img"
            aria-label="Your chosen photo"
            className="photo-view"
            style={{ width: VIEW, height: VIEW }}
          >
            <img
              src={picked.url}
              alt=""
              style={{
                width: picked.width * scale,
                height: picked.height * scale,
                left: -crop.x * scale,
                top: -crop.y * scale,
              }}
            />
          </div>
        ) : (
          <Avatar
            spec={BUILTIN_AVATARS.find((a) => a.id === currentBuiltin)}
            size={VIEW}
            label="Your chosen photo"
          />
        )}
      </div>
      <p className="soft">The photo is checked on this phone first. A photo that does not pass is never uploaded.</p>
      {shownProblem && <p role="alert" className="error-text">{shownProblem}</p>}
      {picked && (
        <div className="photo-sliders">
          <label className="field-label" htmlFor="photo-zoom">Zoom</label>
          <input id="photo-zoom" type="range" min={1} max={4} step={0.05} value={zoom} disabled={busy}
            onChange={(e) => setZoom(Number(e.target.value))} />
          <label className="field-label" htmlFor="photo-x">Move left or right</label>
          <input id="photo-x" type="range" min={0} max={1} step={0.01} value={px} disabled={busy}
            onChange={(e) => setPx(Number(e.target.value))} />
          <label className="field-label" htmlFor="photo-y">Move up or down</label>
          <input id="photo-y" type="range" min={0} max={1} step={0.01} value={py} disabled={busy}
            onChange={(e) => setPy(Number(e.target.value))} />
        </div>
      )}
      <input ref={fileInput} data-testid="photo-file" type="file" accept="image/*" hidden onChange={(e) => void onFile(e)} />
      <button type="button" className="btn btn-outline btn-block" disabled={busy} onClick={() => fileInput.current?.click()}>
        {picked ? 'Choose another photo' : 'Choose a photo'}
      </button>
      <button type="button" className="btn btn-block" disabled={!picked || busy} aria-busy={busy} onClick={() => void use()}>
        Use this photo
      </button>
    </main>
  )
}
