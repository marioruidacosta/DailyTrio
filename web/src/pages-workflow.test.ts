import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const workflow = readFileSync('../.github/workflows/pages.yml', 'utf8')
const home = readFileSync('../docs/index.html', 'utf8')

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
  })
})

describe('home page', () => {
  it('links to the web app', () => {
    expect(home).toContain('<a href="app/">Play in your browser</a>')
  })
})
