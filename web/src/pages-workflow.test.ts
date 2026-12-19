import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const repo = resolve(__dirname, '..', '..')
const workflow = readFileSync(resolve(repo, '.github/workflows/pages.yml'), 'utf8')
const webWorkflow = readFileSync(resolve(repo, '.github/workflows/web.yml'), 'utf8')
const home = readFileSync(resolve(repo, 'docs/index.html'), 'utf8')

/** The YAML list under `paths:` in the first `on:` trigger. */
function pathsOf(yaml: string): string[] {
  const block = /paths:\n((?:\s+- .+\n)+)/.exec(yaml)?.[1] ?? ''
  return [...block.matchAll(/- '([^']+)'/g)].map((m) => m[1])
}

describe('pages workflow', () => {
  it('copies docs/ to the site root', () => {
    expect(workflow).toContain('cp -a docs/. _site/')
    expect(workflow).toContain('test -f _site/.nojekyll')
  })

  it('puts the web build at _site/app', () => {
    expect(workflow).toContain('mkdir -p ../_site/app')
    expect(workflow).toContain('cp -a dist/. ../_site/app/')
  })

  it('fails without the two VITE_ variables', () => {
    expect(workflow).toContain('VITE_SUPABASE_URL: ${{ vars.VITE_SUPABASE_URL }}')
    expect(workflow).toContain('VITE_SUPABASE_PUBLISHABLE_KEY: ${{ vars.VITE_SUPABASE_PUBLISHABLE_KEY }}')
    expect(workflow).toMatch(/exit 1/)
  })

  it('never references the service role key', () => {
    expect(workflow).not.toContain('SUPABASE_SERVICE_ROLE_KEY')
  })

  it('deploys only from main with Pages permissions', () => {
    expect(workflow).toContain('branches: [main]')
    expect(workflow).toContain('pages: write')
    expect(workflow).toContain('id-token: write')
    expect(workflow).toContain('name: github-pages')
    // A manual run from another branch must not publish.
    expect(workflow).toMatch(/deploy:\n\s+needs: build\n(?:\s+#.*\n)?\s+if: github\.ref == 'refs\/heads\/main'/)
  })

  it('runs on the files the site is built from, and by hand', () => {
    expect(pathsOf(workflow)).toEqual([
      'web/**', 'docs/**', 'data/bridge/words.txt', 'data/common-words.txt', '.github/workflows/pages.yml',
    ])
    expect(workflow).toMatch(/^ {2}workflow_dispatch:$/m)
  })

  it('never runs two deploys at once', () => {
    expect(workflow).toMatch(/concurrency:\n\s+group: pages\n\s+cancel-in-progress: false/)
  })

  it('checks the two variables before installing anything', () => {
    const guard = workflow.indexOf('Check the Supabase settings are set')
    expect(guard).toBeGreaterThan(0)
    expect(guard).toBeLessThan(workflow.indexOf('npm ci'))
  })

  it('checks the build before it is copied into the site', () => {
    const check = workflow.indexOf('node scripts/check-build.mjs')
    expect(check).toBeGreaterThan(workflow.indexOf('npm run build'))
    expect(check).toBeLessThan(workflow.indexOf('cp -a dist/. ../_site/app/'))
  })
})

describe('web workflow', () => {
  it('reads the repo only', () => {
    expect(webWorkflow).toMatch(/^permissions:\n {2}contents: read$/m)
  })

  it('checks the build after building it', () => {
    expect(webWorkflow.indexOf('node scripts/check-build.mjs')).toBeGreaterThan(webWorkflow.indexOf('npm run build'))
  })
})

describe('home page', () => {
  it('links to the web app', () => {
    expect(home).toContain('<a href="app/">Play in your browser</a>')
  })
})
