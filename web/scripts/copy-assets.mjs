// Copies what the site fetches at run time into web/public/ before `dev` and `build`; the copies are git-ignored:
// the Bridge word lists from the repo's data/ folder (words/), and the photo-check model from node_modules (nsfw/).
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const FILES = [
  ['data/bridge/words.txt', 'words.txt'],
  ['data/common-words.txt', 'common-words.txt'],
]

export function copyAssets(repoRoot, outDir) {
  mkdirSync(outDir, { recursive: true })
  for (const [from, name] of FILES) {
    const source = join(repoRoot, from)
    if (!existsSync(source)) throw new Error(`copy-assets: missing ${source}`)
    copyFileSync(source, join(outDir, name))
  }
}

const MODEL_DIR = ['nsfwjs', 'dist', 'models', 'mobilenet_v2']

/** Bytes per value of each dtype TensorFlow.js stores in a weight file. */
const DTYPE_BYTES = { float32: 4, int32: 4, float16: 2, uint16: 2, int16: 2, uint8: 1, int8: 1, bool: 1 }

/** The byte length a weights manifest group needs: each weight's values times the stored (maybe quantized) dtype. */
export function manifestBytes(weights) {
  let total = 0
  for (const w of weights) {
    const dtype = w.quantization?.dtype ?? w.dtype
    const size = DTYPE_BYTES[dtype]
    if (!size) throw new Error(`copy-assets: unknown dtype ${dtype} for ${w.name}`)
    total += w.shape.reduce((n, d) => n * d, 1) * size
  }
  return total
}

/**
 * The nsfwjs package only ships its MobileNetV2 (224) model bundled as script (a UMD module holding the model
 * JSON, one holding the weights as base64). The site serves it as plain files instead, so the model loads from
 * the site itself and never from a CDN: model.json plus the weight shard as .bin, the layout TensorFlow.js reads.
 */
export function copyNsfwModel(nodeModules, outDir) {
  const dir = join(nodeModules, ...MODEL_DIR)
  const jsonSource = join(dir, 'model.min.js')
  if (!existsSync(jsonSource)) throw new Error(`copy-assets: missing ${jsonSource}`)
  const require = createRequire(import.meta.url)
  const model = require(jsonSource)
  // Start clean: a weight file left from an older nsfwjs must never be served next to a new model.json.
  rmSync(outDir, { recursive: true, force: true })
  mkdirSync(outDir, { recursive: true })
  for (const group of model.weightsManifest) {
    let written = 0
    group.paths = group.paths.map((path) => {
      const source = join(dir, `${path}.min.js`)
      if (!existsSync(source)) throw new Error(`copy-assets: missing ${source}`)
      const bytes = Buffer.from(require(source), 'base64')
      writeFileSync(join(outDir, `${path}.bin`), bytes)
      written += bytes.length
      return `${path}.bin`
    })
    // A truncated or mis-decoded shard would only fail on a player's phone; fail the build instead.
    const needed = manifestBytes(group.weights)
    if (written !== needed) {
      throw new Error(`copy-assets: ${group.paths.join(', ')} hold ${written} bytes, the manifest needs ${needed}`)
    }
  }
  writeFileSync(join(outDir, 'model.json'), JSON.stringify(model))
}

const here = dirname(fileURLToPath(import.meta.url))
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  copyAssets(resolve(here, '..', '..'), resolve(here, '..', 'public', 'words'))
  copyNsfwModel(resolve(here, '..', 'node_modules'), resolve(here, '..', 'public', 'nsfw'))
}
