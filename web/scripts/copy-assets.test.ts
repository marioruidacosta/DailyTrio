import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { copyAssets, copyNsfwModel } from './copy-assets.mjs'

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

/** The nsfwjs package ships its model as script files: a UMD module with the JSON, and one with the weights in base64. */
function fakeModules() {
  const root = mkdtempSync(join(tmpdir(), 'brainshelf-nsfw-'))
  const dir = join(root, 'nsfwjs', 'dist', 'models', 'mobilenet_v2')
  mkdirSync(dir, { recursive: true })
  const model = { modelTopology: { keras_version: '2.2.4' }, weightsManifest: [{ paths: ['group1-shard1of1'], weights: [] }] }
  writeFileSync(join(dir, 'model.min.js'), `module.exports = ${JSON.stringify(model)};`)
  writeFileSync(join(dir, 'group1-shard1of1.min.js'), `module.exports = "${Buffer.from([1, 2, 3, 250]).toString('base64')}";`)
  return root
}

describe('copy-assets nsfw model', () => {
  it('writes model.json and the weight file the site can serve', () => {
    const modules = fakeModules()
    const out = join(modules, 'out')
    copyNsfwModel(modules, out)
    expect(readdirSync(out).sort()).toEqual(['group1-shard1of1.bin', 'model.json'])
    const json = JSON.parse(readFileSync(join(out, 'model.json'), 'utf8'))
    expect(json.weightsManifest[0].paths).toEqual(['group1-shard1of1.bin'])
    expect(json.modelTopology.keras_version).toBe('2.2.4')
    expect([...readFileSync(join(out, 'group1-shard1of1.bin'))]).toEqual([1, 2, 3, 250])
  })

  it('fails with the missing path when nsfwjs is not installed', () => {
    const root = mkdtempSync(join(tmpdir(), 'brainshelf-nsfw-'))
    expect(() => copyNsfwModel(root, join(root, 'out'))).toThrow(/model\.min\.js/)
  })
})
