// Post-build guard for the lazy photo check (run after `npm run build`, from web/: `node scripts/check-build.mjs`).
// TensorFlow.js and nsfwjs are about 2 MB of script plus a 3.5 MB model. They must stay lazy: the page must not load
// or preload them, and the service worker must not precache them, the word lists or the model. A manualChunks or
// globIgnores change that breaks this fails the build here instead of slowing every player's first visit.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, posix, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** The lazy chunks, by their stable manualChunks names. */
const LAZY_CHUNK = /(^|\/)(tfjs|nudity)-[^/]*\.js$/
/** What the service worker must leave to the network. */
const NOT_PRECACHED = /(^|\/)(tfjs|nudity)-[^/]*\.js$|(^|\/)words\/|(^|\/)nsfw\//

/** Relative modules a chunk imports or re-exports statically; `import("...")` (lazy) is not one. */
export function staticImports(code) {
  const found = new Set()
  const pattern = /\b(?:import|export)\s*(?:[\w$*{}\s,]*?\s*from\s*)?["'](\.{1,2}\/[^"']+)["']/g
  for (const m of code.matchAll(pattern)) found.add(m[1])
  return [...found]
}

/** Every chunk the entry loads before the page runs: the entry and its static imports, transitively. */
export function eagerChunks(assetsDir, entry) {
  const seen = new Set()
  const queue = [entry]
  while (queue.length > 0) {
    const name = queue.shift()
    if (seen.has(name)) continue
    seen.add(name)
    const file = join(assetsDir, name)
    if (!existsSync(file)) continue
    for (const spec of staticImports(readFileSync(file, 'utf8'))) queue.push(posix.normalize(posix.join(posix.dirname(name), spec)))
  }
  return [...seen]
}

/** The module script and the modulepreload links of index.html, as paths relative to the assets folder. */
export function htmlScripts(html) {
  const asset = (src) => src.replace(/^.*\/assets\//, '')
  const entry = /<script[^>]*type="module"[^>]*src="([^"]+)"/.exec(html)?.[1]
  const preloads = [...html.matchAll(/<link[^>]*rel="modulepreload"[^>]*href="([^"]+)"/g)].map((m) => asset(m[1]))
  return { entry: entry ? asset(entry) : null, preloads }
}

/** The URLs in the service worker's precache manifest. */
export function precacheUrls(sw) {
  return [...sw.matchAll(/\burl:\s*["']([^"']+)["']/g)].map((m) => m[1])
}

/** Every problem with the build in [dist]; empty when the photo check stays lazy. */
export function checkBuild(dist) {
  const problems = []
  const html = readFileSync(join(dist, 'index.html'), 'utf8')
  const { entry, preloads } = htmlScripts(html)
  if (!entry) return ['index.html has no module script']
  for (const p of preloads) if (LAZY_CHUNK.test(p)) problems.push(`index.html preloads ${p}`)
  for (const chunk of eagerChunks(join(dist, 'assets'), entry)) {
    if (LAZY_CHUNK.test(chunk)) problems.push(`the entry chunk ${entry} imports ${chunk} statically`)
  }
  const swFile = join(dist, 'sw.js')
  if (!existsSync(swFile)) {
    problems.push('dist/sw.js is missing')
  } else {
    const urls = precacheUrls(readFileSync(swFile, 'utf8'))
    if (urls.length === 0) problems.push('sw.js has no precache manifest')
    for (const url of urls) if (NOT_PRECACHED.test(url)) problems.push(`sw.js precaches ${url}`)
  }
  return problems
}

const here = dirname(fileURLToPath(import.meta.url))
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dist = resolve(process.argv[2] ?? join(here, '..', 'dist'))
  const problems = checkBuild(dist)
  if (problems.length > 0) {
    for (const p of problems) console.error(`check-build: ${p}`)
    process.exit(1)
  }
  console.log(`check-build: ${dist} keeps tfjs and nsfwjs lazy and out of the precache`)
}
