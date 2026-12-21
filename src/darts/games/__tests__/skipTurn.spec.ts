import { describe, expect, it } from 'vitest'
import { newGame, skipTurn, throwDart, type GameState } from '..'
import { createCricket, throwCricket } from '../cricket'
import { createX01, throwX01 } from '../x01'
import { record, startHistory, undo } from '../history'
import { dart, throwAll } from './helpers'

const x01 = (s: ReturnType<typeof createX01>, ...c: string[]) => throwAll(s, c, throwX01)
const play = (s: GameState, ...c: string[]) => c.reduce((g, code) => throwDart(g, dart(code)), s)

describe('skipTurn: 501', () => {
  it('passes the turn and resets the dart count without changing any score', () => {
    const s = skipTurn(x01(createX01(['A', 'B']), 'T20'))
    expect(s.current).toBe(1)
    expect(s.dartsInTurn).toBe(0)
    expect(s.players.map((p) => p.remaining)).toEqual([441, 501])
  })

  it('works before any dart was thrown (three misses)', () => {
    const s = skipTurn(createX01(['A', 'B']))
    expect(s.current).toBe(1)
  })

  it('keeps a solo player on turn, and records the new turn start', () => {
    const s = skipTurn(x01(createX01(['A']), 'T20'))
    expect(s.current).toBe(0)
    expect(s.players[0]!.turnStart).toBe(441)
  })

  it("sets the next player's turn start so a later bust restores the right score", () => {
    let s = skipTurn(createX01(['A', 'B'], 100)) // A gives the turn away: B to throw
    s = skipTurn(x01(s, 'S20')) // B scores 20 (80 left) and skips: A to throw
    s = skipTurn(s) // A skips: B to throw again, whose turn now starts at 80
    expect(s.current).toBe(1)
    s = x01(s, 'T20', 'T20') // 80 -> 20 -> bust (60 > 20): back to 80, not 100
    expect(s.players[1]!.remaining).toBe(80)
    expect(s.current).toBe(0)
  })

  it('clears a previous bust message', () => {
    const bust = x01(createX01(['A', 'B'], 40), 'T20')
    expect(bust.message).toMatch(/Bust/)
    expect(skipTurn(bust).message).toBe('')
  })

  it('does nothing once the game is won', () => {
    const won = x01(createX01(['A', 'B'], 40), 'D20')
    expect(skipTurn(won)).toBe(won)
  })

  it('does not mutate the previous state', () => {
    const before = x01(createX01(['A', 'B']), 'T20')
    const snapshot = structuredClone(before)
    skipTurn(before)
    expect(before).toEqual(snapshot)
  })
})

describe('skipTurn: cricket', () => {
  it('passes the turn and resets the dart count, keeping marks and scores', () => {
    const before = throwCricket(createCricket(['A', 'B']), dart('T20'))
    const s = skipTurn(before)
    expect(s.current).toBe(1)
    expect(s.dartsInTurn).toBe(0)
    expect(s.players).toEqual(before.players)
  })

  it('wraps around with four players', () => {
    let s: GameState = newGame('cricket', ['A', 'B', 'C', 'D'])
    for (let i = 0; i < 5; i++) s = skipTurn(s)
    expect(s.current).toBe(1)
  })

  it('keeps a solo player on turn', () => {
    expect(skipTurn(newGame('cricket', ['Solo'])).current).toBe(0)
  })

  it('does nothing once the game is won', () => {
    const solo = newGame('cricket', ['Solo'])
    const won = play(solo, 'T20', 'T19', 'T18', 'T17', 'T16', 'T15', 'BULL', 'OB')
    expect(won.winner).toBe(0)
    expect(skipTurn(won)).toBe(won)
  })

  it('does not mutate the previous state', () => {
    const before = throwCricket(createCricket(['A', 'B']), dart('T20'))
    const snapshot = structuredClone(before)
    skipTurn(before)
    expect(before).toEqual(snapshot)
  })
})

describe('skipTurn with undo history', () => {
  it('can be undone like a dart', () => {
    let h = startHistory(newGame('x01', ['A', 'B']))
    h = record(h, throwDart(h.present, dart('T20')))
    h = record(h, skipTurn(h.present))
    expect(h.present.current).toBe(1)
    h = undo(h)
    expect(h.present.current).toBe(0)
    expect(h.present.dartsInTurn).toBe(1)
  })
})
