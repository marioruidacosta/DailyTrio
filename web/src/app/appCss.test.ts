import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// jsdom does not apply stylesheets, so these check the rules themselves.
const css = readFileSync(resolve(__dirname, 'app.css'), 'utf8')
const boardCss = readFileSync(resolve(__dirname, '../screens/board/board.css'), 'utf8')

/** The declarations of the one rule whose selector is exactly [selector]. */
function rule(selector: string, sheet = css): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = sheet.match(new RegExp(`^${escaped} \\{([^}]*)\\}`, 'm'))
  if (!match) throw new Error(`no rule for ${selector}`)
  return match[1]
}

describe('app.css', () => {
  it('puts the dialog scrim above the fixed bottom nav', () => {
    expect(rule('.scrim')).toMatch(/z-index: 20;/)
    expect(rule('.nav')).not.toMatch(/z-index/)
  })

  it('fills a danger confirm with the error colour and paper text', () => {
    const filled = rule('.btn.btn-danger:not(.btn-outline)')
    expect(filled).toMatch(/background: var\(--error\);/)
    expect(filled).toMatch(/border-color: var\(--error\);/)
    expect(filled).toMatch(/color: var\(--paper\);/)
    // The outline variant stays red text on the page.
    expect(rule('.btn-danger')).toMatch(/color: var\(--error\);/)
  })

  it('keeps the page, the nav and the toast clear of every safe-area edge', () => {
    const body = rule('body')
    for (const side of ['top', 'right', 'bottom', 'left']) expect(body).toContain(`env(safe-area-inset-${side})`)
    expect(rule('.nav')).toMatch(/env\(safe-area-inset-left\)/)
    expect(rule('.nav')).toMatch(/env\(safe-area-inset-right\)/)
    const toast = rule('.toast', boardCss)
    expect(toast).toMatch(/left: max\(16px, env\(safe-area-inset-left\)\)/)
    expect(toast).toMatch(/right: max\(16px, env\(safe-area-inset-right\)\)/)
  })

  it('stops double-tap zoom on every tappable control', () => {
    expect(rule('button, a, .token, .btn, .icon-btn, .book-result, .avatar-option')).toMatch(/touch-action: manipulation;/)
  })
})
