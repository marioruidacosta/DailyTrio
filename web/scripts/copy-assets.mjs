// Copies the Bridge word lists from the repo's data/ folder into web/public/words/ so the site can fetch them.
// Runs before `dev` and `build`; the copies are git-ignored.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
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

const here = dirname(fileURLToPath(import.meta.url))
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  copyAssets(resolve(here, '..', '..'), resolve(here, '..', 'public', 'words'))
}
