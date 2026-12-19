import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { copyAssets, copyNsfwModel, manifestBytes } from './copy-assets.mjs'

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
function fakeModules(weights: unknown[] = [{ name: 'w', shape: [2, 2], dtype: 'float32', quantization: { dtype: 'uint8' } }]) {
  const root = mkdtempSync(join(tmpdir(), 'brainshelf-nsfw-'))
  const dir = join(root, 'nsfwjs', 'dist', 'models', 'mobilenet_v2')
  mkdirSync(dir, { recursive: true })
  const model = { modelTopology: { keras_version: '2.2.4' }, weightsManifest: [{ paths: ['group1-shard1of1'], weights }] }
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

  it('fails when a weight file is not the size the manifest needs', () => {
    const modules = fakeModules([{ name: 'w', shape: [2, 2], dtype: 'float32' }])
    expect(() => copyNsfwModel(modules, join(modules, 'out'))).toThrow(/hold 4 bytes, the manifest needs 16/)
  })

  it('clears what an older copy left behind', () => {
    const modules = fakeModules()
    const out = join(modules, 'out')
    mkdirSync(out, { recursive: true })
    writeFileSync(join(out, 'group1-shard9of9.bin'), 'old')
    copyNsfwModel(modules, out)
    expect(readdirSync(out).sort()).toEqual(['group1-shard1of1.bin', 'model.json'])
  })

  it('sizes a manifest group by shape and stored dtype', () => {
    expect(manifestBytes([])).toBe(0)
    expect(manifestBytes([{ name: 'a', shape: [3, 3, 3, 32], dtype: 'float32', quantization: { dtype: 'uint8' } }])).toBe(864)
    expect(manifestBytes([{ name: 'b', shape: [10], dtype: 'float32' }, { name: 'c', shape: [], dtype: 'int32' }])).toBe(44)
    expect(() => manifestBytes([{ name: 'd', shape: [1], dtype: 'complex64' }])).toThrow(/unknown dtype complex64/)
  })

  it('fails with the missing path when nsfwjs is not installed', () => {
    const root = mkdtempSync(join(tmpdir(), 'brainshelf-nsfw-'))
    expect(() => copyNsfwModel(root, join(root, 'out'))).toThrow(/model\.min\.js/)
  })
})
