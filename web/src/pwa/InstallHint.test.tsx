import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { InstallHint } from './InstallHint'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36'
const TEXT = 'Add Brainshelf to your Home Screen: tap Share, then Add to Home Screen'

function setBrowser(userAgent: string, standalone: boolean | undefined, displayModeStandalone = false) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent)
  Object.defineProperty(navigator, 'standalone', { value: standalone, configurable: true })
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: displayModeStandalone && query === '(display-mode: standalone)',
    media: query,
  })) as unknown as typeof window.matchMedia
}

beforeEach(() => localStorage.clear())
afterEach(() => {
  vi.restoreAllMocks()
  Reflect.deleteProperty(navigator, 'standalone')
})

describe('InstallHint', () => {
  it('hint shows in iPhone Safari', () => {
    setBrowser(IPHONE, false)
    render(<InstallHint />)
    expect(screen.getByText(TEXT)).toBeInTheDocument()
  })

  it('hint hides when installed', () => {
    setBrowser(IPHONE, true)
    const { container } = render(<InstallHint />)
    expect(container).toBeEmptyDOMElement()
  })

  it('hint hides when the display mode is standalone', () => {
    setBrowser(IPHONE, false, true)
    const { container } = render(<InstallHint />)
    expect(container).toBeEmptyDOMElement()
  })

  it('hint hides in a non-iPhone browser', () => {
    setBrowser(ANDROID, undefined)
    const { container } = render(<InstallHint />)
    expect(container).toBeEmptyDOMElement()
  })

  it('hint stays hidden after dismiss', () => {
    setBrowser(IPHONE, false)
    const { unmount } = render(<InstallHint />)
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText(TEXT)).not.toBeInTheDocument()
    expect(localStorage.getItem('installHintDismissed')).not.toBeNull()
    unmount()
    render(<InstallHint />)
    expect(screen.queryByText(TEXT)).not.toBeInTheDocument()
  })

  it('hint is hidden when storage throws', () => {
    setBrowser(IPHONE, false)
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    const { container } = render(<InstallHint />)
    expect(container).toBeEmptyDOMElement()
  })

  it('dismiss still hides the hint when storage cannot be written', () => {
    setBrowser(IPHONE, false)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    render(<InstallHint />)
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText(TEXT)).not.toBeInTheDocument()
  })
})
