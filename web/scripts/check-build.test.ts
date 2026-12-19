import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkBuild, staticImports } from './check-build.mjs'

const GOOD_SW = 'define(["./workbox-1"],function(s){s.precacheAndRoute([{url:"index.html",revision:"1"},{url:"assets/index-A.js",revision:null},{url:"assets/helpers-B.js",revision:null}],{})})'
const GOOD_HTML = '<script type="module" crossorigin src="/DailyTrio/app/assets/index-A.js"></script>\n<link rel="modulepreload" crossorigin href="/DailyTrio/app/assets/helpers-B.js">'
const GOOD_ENTRY = 'import{g as a}from"./helpers-B.js";const t=()=>import("./tfjs-C.js");const n=()=>import("./nudity-D.js");'

function dist(files: { html?: string; sw?: string | null; entry?: string; helpers?: string } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'brainshelf-dist-'))
  mkdirSync(join(root, 'assets'))
  writeFileSync(join(root, 'index.html'), files.html ?? GOOD_HTML)
  if (files.sw !== null) writeFileSync(join(root, 'sw.js'), files.sw ?? GOOD_SW)
  writeFileSync(join(root, 'assets', 'index-A.js'), files.entry ?? GOOD_ENTRY)
  writeFileSync(join(root, 'assets', 'helpers-B.js'), files.helpers ?? 'var u=1;export{u as g}')
  writeFileSync(join(root, 'assets', 'tfjs-C.js'), 'export const tf=1')
  writeFileSync(join(root, 'assets', 'nudity-D.js'), 'export const n=1')
  return root
}

describe('check-build', () => {
  it('passes a build that keeps the photo check lazy', () => {
    expect(checkBuild(dist())).toEqual([])
  })

  it('fails when the entry chunk imports tfjs statically', () => {
    const entry = 'import{t}from"./tfjs-C.js";' + GOOD_ENTRY
    expect(checkBuild(dist({ entry }))).toEqual(['the entry chunk index-A.js imports tfjs-C.js statically'])
  })

  it('fails when a chunk the entry loads imports nsfwjs statically', () => {
    expect(checkBuild(dist({ helpers: 'import"./nudity-D.js";var u=1;export{u as g}' }))).toEqual([
      'the entry chunk index-A.js imports nudity-D.js statically',
    ])
  })

  it.each([
    ['TensorFlow.js', 'const v=e.getNumber("WEBGL_VERSION");'],
    ['TensorFlow.js', 'const n="tfjs-core";'],
    ['nsfwjs', 'class NSFWJS{};'],
  ])('fails when the entry chunk has %s merged into it', (library, code) => {
    expect(checkBuild(dist({ entry: code + GOOD_ENTRY }))).toEqual([`the eager chunk index-A.js contains ${library}`])
  })

  it('fails when a preloaded chunk has TensorFlow.js merged into it', () => {
    expect(checkBuild(dist({ helpers: 'var u=1;const b="tfjs-backend-webgl";export{u as g}' }))).toEqual([
      'the eager chunk helpers-B.js contains TensorFlow.js',
    ])
  })

  it('fails when index.html preloads tfjs', () => {
    const html = GOOD_HTML + '\n<link rel="modulepreload" crossorigin href="/DailyTrio/app/assets/tfjs-C.js">'
    expect(checkBuild(dist({ html }))).toEqual(['index.html preloads tfjs-C.js'])
  })

  it.each(['assets/tfjs-C.js', 'assets/nudity-D.js', 'words/words.txt', 'nsfw/model.json', 'nsfw/group1-shard1of1.bin'])(
    'fails when sw.js precaches %s',
    (url) => {
      const sw = GOOD_SW.replace('{url:"index.html"', `{url:"${url}",revision:"2"},{url:"index.html"`)
      expect(checkBuild(dist({ sw }))).toEqual([`sw.js precaches ${url}`])
    },
  )

  it('fails without a service worker or a precache manifest', () => {
    expect(checkBuild(dist({ sw: null }))).toEqual(['dist/sw.js is missing'])
    expect(checkBuild(dist({ sw: 'self.skipWaiting()' }))).toEqual(['sw.js has no precache manifest'])
  })

  it('tells static imports from lazy ones', () => {
    expect(staticImports('import{a}from"./x.js";import"./y.js";export{b}from"../z.js";import("./lazy.js")')).toEqual([
      './x.js', './y.js', '../z.js',
    ])
  })
})
