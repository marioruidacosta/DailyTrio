import { useState } from 'react'

const KEY = 'installHintDismissed'

function isIosSafari(): boolean {
  const ua = navigator.userAgent
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
  // Chrome, Firefox and Edge on iOS cannot add to the Home Screen the way this hint says.
  return ios && !/CriOS|FxiOS|EdgiOS/.test(ua)
}

function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean }
  return nav.standalone === true || (window.matchMedia?.('(display-mode: standalone)').matches ?? false)
}

/** False when storage is blocked: a hint we cannot dismiss for good is better left out. */
function shouldShow(): boolean {
  if (!isIosSafari() || isStandalone()) return false
  try {
    return localStorage.getItem(KEY) === null
  } catch {
    return false
  }
}

/** Tells iPhone Safari visitors how to install the site. */
export function InstallHint() {
  const [visible, setVisible] = useState(shouldShow)
  if (!visible) return null
  function dismiss() {
    try {
      localStorage.setItem(KEY, '1')
    } catch {
      // Hidden for this visit only.
    }
    setVisible(false)
  }
  return (
    <aside className="install-hint">
      <p>Add Brainshelf to your Home Screen: tap Share, then Add to Home Screen</p>
      <button type="button" className="btn btn-outline" onClick={dismiss}>
        Dismiss
      </button>
    </aside>
  )
}
