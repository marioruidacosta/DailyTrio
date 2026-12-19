import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { AboutScreen } from './AboutScreen'

describe('AboutScreen', () => {
  it('about credits the book sources', () => {
    render(<AboutScreen />)
    expect(screen.getByText(/Wikidata \(CC0\)/)).toBeInTheDocument()
    expect(screen.getByText(/Project Gutenberg/)).toBeInTheDocument()
  })

  it('explains all five puzzles', () => {
    render(<AboutScreen />)
    for (const name of ['Secret Rule', 'Glyph', 'Bridge', 'First Line', 'Shelf Order']) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument()
    }
  })

  it('links to terms, privacy and delete account', () => {
    render(<AboutScreen />)
    const base = 'https://marioruidacosta.github.io/DailyTrio'
    expect(screen.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute('href', `${base}/privacy.html`)
    expect(screen.getByRole('link', { name: 'Terms of use' })).toHaveAttribute('href', `${base}/terms.html`)
    expect(screen.getByRole('link', { name: 'How to delete your account' })).toHaveAttribute(
      'href',
      `${base}/delete-account.html`,
    )
  })

  it('tells iPhone players the Home Screen app has its own sign-in', () => {
    render(<AboutScreen />)
    expect(
      screen.getByText('On iPhone, the Home Screen app keeps its own sign-in: sign in once inside it.'),
    ).toBeInTheDocument()
  })
})
