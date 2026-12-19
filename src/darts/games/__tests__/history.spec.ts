import { describe, expect, it } from 'vitest'
import { canUndo, record, startHistory, undo } from '../history'
import { createX01, throwX01 } from '../x01'
import { createCricket, throwCricket } from '../cricket'
import { dart } from './helpers'

describe('history', () => {
  it('cannot undo a fresh history, and undo is then a no-op', () => {
    const h = startHistory(1)
    expect(canUndo(h)).toBe(false)
    expect(undo(h)).toBe(h)
  })

  it('records states and undoes them one at a time', () => {
    let h = startHistory(0)
    h = record(h, 1)
    h = record(h, 2)
    expect(h.present).toBe(2)
    h = undo(h)
    expect(h.present).toBe(1)
    h = undo(h)
    expect(h.present).toBe(0)
    expect(canUndo(h)).toBe(false)
  })

  it('undoes a dart in 501, including the turn change after the third dart', () => {
    let h = startHistory(createX01(['A', 'B']))
    for (const c of ['T20', 'T20', 'T20']) h = record(h, throwX01(h.present, dart(c)))
    expect(h.present.current).toBe(1)
    h = undo(h)
    expect(h.present.current).toBe(0)
    expect(h.present.players[0]!.remaining).toBe(381)
    expect(h.present.dartsInTurn).toBe(2)
  })

  it('undoes a bust', () => {
    let h = startHistory(createX01(['A', 'B'], 40))
    h = record(h, throwX01(h.present, dart('T20')))
    expect(h.present.players[0]!.remaining).toBe(40)
    expect(h.present.current).toBe(1)
    h = undo(h)
    expect(h.present.current).toBe(0)
    expect(h.present.dartsInTurn).toBe(0)
  })

  it('undoes a winning dart so the game can continue', () => {
    let h = startHistory(createX01(['A'], 40))
    h = record(h, throwX01(h.present, dart('D20')))
    expect(h.present.winner).toBe(0)
    h = undo(h)
    expect(h.present.winner).toBeNull()
    expect(h.present.players[0]!.remaining).toBe(40)
  })

  it('undoes cut-throat points given to opponents', () => {
    let h = startHistory(createCricket(['A', 'B']))
    h = record(h, throwCricket(h.present, dart('T20')))
    h = record(h, throwCricket(h.present, dart('T20')))
    expect(h.present.players[1]!.score).toBe(60)
    h = undo(h)
    expect(h.present.players[1]!.score).toBe(0)
    expect(h.present.players[0]!.marks[20]).toBe(3)
  })
})
