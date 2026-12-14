import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { GameError } from '../../api/play'
import type { ActionResult, AttemptView, DayView, PuzzleView } from '../../api/types'
import { attempt, playWith } from '../../test-fakes'
import { Harness } from '../../test-harness'
import { PuzzleRoute } from '../puzzle/PuzzleRoute'
import { useShelf } from './useShelf'

const DATE = '2026-12-14'
const BOOKS = [
  { id: 's1', title: 'Alpha', author: 'Ann' },
  { id: 's2', title: 'Beta', author: 'Ben' },
  { id: 's3', title: 'Gamma', author: 'Gus' },
  { id: 's4', title: 'Delta', author: 'Dee' },
  { id: 's5', title: 'Epsilon', author: 'Eve' },
]
const IDS = BOOKS.map((b) => b.id)

type ShelfPuzzle = Extract<PuzzleView, { kind: 'shelf_order' }>

function puzzleWith(extra: Partial<AttemptView> = {}, status: 'playing' | 'solved' = 'playing'): ShelfPuzzle {
  return { kind: 'shelf_order', difficulty: 3, attempt: attempt(status, status === 'solved' ? 80 : 0, extra), public: { books: BOOKS } }
}

const day = (p: PuzzleView): DayView => ({ date: DATE, puzzles: [p] })

function renderScreen(play: ReturnType<typeof playWith>) {
  return render(
    <Harness play={play} route={`/play/${DATE}/shelf_order`}>
      <Routes>
        <Route path="/play/:date/:kind" element={<PuzzleRoute />} />
      </Routes>
    </Harness>,
  )
}

/** The titles on screen, top to bottom. */
const shown = () => screen.getAllByRole('listitem').map((li) => li.getAttribute('data-book'))
const card = (title: string) => screen.getByRole('listitem', { name: new RegExp(`^${title} by`) })
const moveDown = (title: string) => fireEvent.click(within(card(title)).getByRole('button', { name: /^Move down/ }))
const moveUp = (title: string) => fireEvent.click(within(card(title)).getByRole('button', { name: /^Move up/ }))

const wrongTry = (order: string[], positions: boolean[]): ActionResult => ({
  attempt: attempt('playing', 0, { tries: [{ order, positions }] }),
  verdict: { type: 'shelf', correct: false, positions },
})

describe('ShelfScreen', () => {
  it("starts in the server's order", async () => {
    renderScreen(playWith(day(puzzleWith())))
    expect(await screen.findByText('4 of 4 left')).toBeInTheDocument()
    expect(shown()).toEqual(IDS)
    expect(screen.getByText('Oldest')).toBeInTheDocument()
    expect(screen.getByText('Newest')).toBeInTheDocument()
    expect(card('Beta')).toHaveAccessibleName('Beta by Ben, position 2 of 5')
  })

  it('starts from the last try when there is one', async () => {
    const order = ['s2', 's1', 's3', 's4', 's5']
    renderScreen(playWith(day(puzzleWith({ tries: [{ order, positions: [false, false, true, true, true] }] }))))
    await screen.findByText('3 of 4 left')
    expect(shown()).toEqual(order)
  })

  it('move up skips a locked book', async () => {
    // s2 is locked in slot 1: the book in slot 2 moves past it to slot 0.
    renderScreen(playWith(day(puzzleWith({ hint: { type: 'lock', book: 's2', position: 1 }, hintUsed: true }))))
    await screen.findByText('4 of 4 left')
    expect(card('Beta')).toHaveAccessibleName('Beta by Ben, position 2 of 5, locked by the hint')
    expect(within(card('Beta')).queryByRole('button', { name: /^Move/ })).not.toBeInTheDocument()
    moveUp('Gamma')
    expect(shown()).toEqual(['s3', 's2', 's1', 's4', 's5'])
    expect(within(card('Gamma')).queryByRole('button', { name: /^Move up/ })).not.toBeInTheDocument()
  })

  it('the first and last book have only one move button', async () => {
    renderScreen(playWith(day(puzzleWith())))
    await screen.findByText('4 of 4 left')
    expect(within(card('Alpha')).queryByRole('button', { name: /^Move up/ })).not.toBeInTheDocument()
    expect(within(card('Alpha')).getByRole('button', { name: /^Move down/ })).toBeInTheDocument()
    expect(within(card('Epsilon')).queryByRole('button', { name: /^Move down/ })).not.toBeInTheDocument()
  })

  it('a wrong try marks positions', async () => {
    const submitted = ['s2', 's1', 's3', 's4', 's5']
    const shelfSubmit = vi.fn().mockResolvedValue(wrongTry(submitted, [false, false, true, true, true]))
    renderScreen(playWith(day(puzzleWith()), { shelfSubmit }))
    await screen.findByText('4 of 4 left')
    moveDown('Alpha')
    fireEvent.click(screen.getByRole('button', { name: 'Check order' }))
    expect(await screen.findByText('3 of 4 left')).toBeInTheDocument()
    expect(shelfSubmit).toHaveBeenCalledWith(DATE, submitted)
    expect(card('Gamma')).toHaveAccessibleName('Gamma by Gus, position 3 of 5, in the right place')
    expect(card('Alpha')).toHaveAccessibleName('Alpha by Ann, position 2 of 5')
  })

  it('marks clear after a move', async () => {
    const order = ['s2', 's1', 's3', 's4', 's5']
    renderScreen(playWith(day(puzzleWith({ tries: [{ order, positions: [false, false, true, true, true] }] }))))
    await screen.findByText('3 of 4 left')
    expect(card('Gamma')).toHaveAccessibleName(/in the right place/)
    moveDown('Delta')
    expect(card('Gamma')).not.toHaveAccessibleName(/in the right place/)
    expect(card('Epsilon')).not.toHaveAccessibleName(/in the right place/)
  })

  it('submit is off while the draft is the last tried order', async () => {
    const order = ['s2', 's1', 's3', 's4', 's5']
    renderScreen(playWith(day(puzzleWith({ tries: [{ order, positions: [false, false, true, true, true] }] }))))
    await screen.findByText('3 of 4 left')
    expect(screen.getByRole('button', { name: 'Check order' })).toBeDisabled()
    moveDown('Alpha')
    expect(screen.getByRole('button', { name: 'Check order' })).toBeEnabled()
    moveUp('Alpha')
    expect(screen.getByRole('button', { name: 'Check order' })).toBeDisabled()
  })

  it('ignores a second submit while busy', async () => {
    // Both calls run in one tick, before any re-render, so only the busy guard can stop the second.
    let resolve: (r: ActionResult) => void = () => {}
    const shelfSubmit = vi.fn().mockReturnValue(new Promise<ActionResult>((r) => (resolve = r)))
    const apply = vi.fn()
    const wrapper = ({ children }: { children: ReactNode }) => (
      <Harness play={playWith(day(puzzleWith()), { shelfSubmit })}>{children}</Harness>
    )
    const { result } = renderHook(() => useShelf({ date: DATE, puzzle: puzzleWith(), apply, reload: vi.fn() }), { wrapper })
    act(() => {
      result.current.submit()
      result.current.submit()
    })
    expect(shelfSubmit).toHaveBeenCalledTimes(1)
    await act(async () => resolve(wrongTry(IDS, [true, true, true, true, true])))
    expect(apply).toHaveBeenCalledTimes(1)
  })

  it('keeps the draft when the call fails', async () => {
    const submitted = ['s2', 's1', 's3', 's4', 's5']
    const shelfSubmit = vi.fn().mockRejectedValueOnce(new GameError('NETWORK')).mockResolvedValue(wrongTry(submitted, [false, false, true, true, true]))
    renderScreen(playWith(day(puzzleWith()), { shelfSubmit }))
    await screen.findByText('4 of 4 left')
    moveDown('Alpha')
    fireEvent.click(screen.getByRole('button', { name: 'Check order' }))
    expect(await screen.findByText('No connection. Check your network and try again.')).toBeInTheDocument()
    expect(shown()).toEqual(submitted)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('3 of 4 left')).toBeInTheDocument()
    expect(shelfSubmit).toHaveBeenCalledTimes(2)
    expect(shelfSubmit).toHaveBeenLastCalledWith(DATE, submitted)
  })

  it('does not replay a failed submit after the draft changed', async () => {
    const shelfSubmit = vi.fn().mockRejectedValue(new GameError('NETWORK'))
    renderScreen(playWith(day(puzzleWith()), { shelfSubmit }))
    await screen.findByText('4 of 4 left')
    moveDown('Alpha')
    fireEvent.click(screen.getByRole('button', { name: 'Check order' }))
    await screen.findByRole('button', { name: 'Try again' })
    moveDown('Beta')
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
    expect(shelfSubmit).toHaveBeenCalledTimes(1)
  })

  it('hint locks the book from the reply', async () => {
    const hint = vi.fn().mockResolvedValue({
      attempt: attempt('playing', 0, { hint: { type: 'lock', book: 's5', position: 0 }, hintUsed: true }),
      verdict: null,
    } satisfies ActionResult)
    renderScreen(playWith(day(puzzleWith()), { hint }))
    await screen.findByText('4 of 4 left')
    fireEvent.click(screen.getByRole('button', { name: 'Hint' }))
    await screen.findByLabelText(/Epsilon by Eve, position 1 of 5, locked by the hint/)
    // The locked book swaps with the one that sat in its slot.
    expect(shown()).toEqual(['s5', 's2', 's3', 's4', 's1'])
  })

  it('a finished puzzle shows no lock', async () => {
    const solved = puzzleWith({ hint: { type: 'lock', book: 's2', position: 1 }, hintUsed: true, tries: [{ order: IDS, positions: [true, true, true, true, true] }] }, 'solved')
    renderScreen(playWith(day(solved)))
    await screen.findByRole('listitem', { name: /^Beta by/ })
    expect(screen.queryByLabelText(/locked by the hint/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Move/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Check order' })).not.toBeInTheDocument()
    expect(screen.queryByText(/of 4 left/)).not.toBeInTheDocument()
  })

  describe('dragging a handle', () => {
    // jsdom has no layout: every card is 50px tall and 8px apart; capture calls are recorded.
    function setup() {
      const captured: string[] = []
      // jsdom has no PointerEvent, so pointerId and clientY would be lost.
      if (!('PointerEvent' in window)) {
        class FakePointerEvent extends MouseEvent {
          pointerId: number
          constructor(type: string, init: PointerEventInit = {}) {
            super(type, init)
            this.pointerId = init.pointerId ?? 0
          }
        }
        Object.assign(window, { PointerEvent: FakePointerEvent })
      }
      Object.assign(HTMLElement.prototype, {
        setPointerCapture: (id: number) => captured.push(`set${id}`),
        releasePointerCapture: (id: number) => captured.push(`release${id}`),
        hasPointerCapture: () => true,
      })
      return captured
    }
    const rect = (h: number) => ({ height: h, top: 0, bottom: h, left: 0, right: 100, width: 100, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect

    it('drops after the cards it passed and releases the capture', async () => {
      const captured = setup()
      renderScreen(playWith(day(puzzleWith())))
      await screen.findByText('4 of 4 left')
      for (const li of screen.getAllByRole('listitem')) li.getBoundingClientRect = () => rect(50)
      const handle = within(card('Alpha')).getByTestId('drag-handle')
      fireEvent.pointerDown(handle, { pointerId: 7, clientY: 10 })
      fireEvent.pointerMove(handle, { pointerId: 7, clientY: 10 + 100 })
      fireEvent.pointerUp(handle, { pointerId: 7, clientY: 10 + 100 })
      expect(shown()).toEqual(['s2', 's3', 's1', 's4', 's5'])
      expect(captured).toEqual(['set7', 'release7'])
    })

    it('cancel drops nothing and releases the capture', async () => {
      const captured = setup()
      renderScreen(playWith(day(puzzleWith())))
      await screen.findByText('4 of 4 left')
      for (const li of screen.getAllByRole('listitem')) li.getBoundingClientRect = () => rect(50)
      const handle = within(card('Alpha')).getByTestId('drag-handle')
      fireEvent.pointerDown(handle, { pointerId: 3, clientY: 0 })
      fireEvent.pointerMove(handle, { pointerId: 3, clientY: 200 })
      fireEvent.pointerCancel(handle, { pointerId: 3 })
      expect(shown()).toEqual(IDS)
      expect(captured).toEqual(['set3', 'release3'])
    })
  })
})

