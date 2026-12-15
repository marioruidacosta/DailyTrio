import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// jsdom does not apply stylesheets, so these check the rules themselves.
const css = readFileSync(resolve(__dirname, 'app.css'), 'utf8')

/** The declarations of the one rule whose selector is exactly [selector]. */
function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = css.match(new RegExp(`^${escaped} \\{([^}]*)\\}`, 'm'))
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
})
