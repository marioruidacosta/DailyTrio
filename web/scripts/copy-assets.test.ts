import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { copyAssets } from './copy-assets.mjs'

function fakeRepo() {
  const root = mkdtempSync(join(tmpdir(), 'brainshelf-assets-'))
  mkdirSync(join(root, 'data', 'bridge'), { recursive: true })
  writeFileSync(join(root, 'data', 'bridge', 'words.txt'), 'apple\nbanana\n')
  writeFileSync(join(root, 'data', 'common-words.txt'), 'apple\n')
  return root
}

describe('copy-assets', () => {
  it('copies both word files', () => {
    const root = fakeRepo()
    const out = join(root, 'web', 'public', 'words')
    copyAssets(root, out)
    expect(readdirSync(out).sort()).toEqual(['common-words.txt', 'words.txt'])
    expect(readFileSync(join(out, 'words.txt'), 'utf8')).toBe('apple\nbanana\n')
    expect(readFileSync(join(out, 'common-words.txt'), 'utf8')).toBe('apple\n')
  })

  it('fails with the missing path when a data file is absent', () => {
    const root = mkdtempSync(join(tmpdir(), 'brainshelf-assets-'))
    expect(() => copyAssets(root, join(root, 'out'))).toThrow(/words\.txt/)
  })
})
