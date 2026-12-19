import { describe, expect, it } from 'vitest'
import { createX01, throwX01 } from '../x01'
import { throwAll } from './helpers'

const play = (s: ReturnType<typeof createX01>, ...codes: string[]) => throwAll(s, codes, throwX01)

describe('501 double out', () => {
  it('starts every player at 501', () => {
    expect(createX01(['A', 'B']).players.map((p) => p.remaining)).toEqual([501, 501])
  })

  it('subtracts the score and passes the turn after three darts', () => {
    const s = play(createX01(['A', 'B']), 'T20', 'T20', 'T20')
    expect(s.players[0]!.remaining).toBe(321)
    expect(s.current).toBe(1)
    expect(s.dartsInTurn).toBe(0)
  })

  it('counts a miss as a dart', () => {
    const s = play(createX01(['A', 'B']), 'M', 'M', 'M')
    expect(s.current).toBe(1)
    expect(s.players[0]!.remaining).toBe(501)
  })

  it('busts when going below zero and restores the turn start', () => {
    let s = createX01(['A', 'B'], 40)
    s = play(s, 'S5', 'T20')
    expect(s.players[0]!.remaining).toBe(40)
    expect(s.current).toBe(1)
    expect(s.message).toMatch(/Bust/)
  })

  it('busts when leaving exactly 1', () => {
    const s = play(createX01(['A', 'B'], 40), 'S19', 'S20')
    expect(s.players[0]!.remaining).toBe(40)
    expect(s.current).toBe(1)
  })

  it('busts on reaching 0 with a single', () => {
    const s = play(createX01(['A', 'B'], 20), 'S20')
    expect(s.winner).toBeNull()
    expect(s.players[0]!.remaining).toBe(20)
    expect(s.current).toBe(1)
  })

  it('wins on a double', () => {
    const s = play(createX01(['A', 'B'], 40), 'D20')
    expect(s.winner).toBe(0)
    expect(s.players[0]!.remaining).toBe(0)
  })

  it('wins on the bullseye (a double)', () => {
    expect(play(createX01(['A'], 50), 'BULL').winner).toBe(0)
  })

  it('does not accept an outer bull as a finish', () => {
    expect(play(createX01(['A', 'B'], 25), 'OB').winner).toBeNull()
  })

  it('works for a single player and keeps the turn start in sync', () => {
    let s = play(createX01(['A']), 'S20', 'S20', 'S20')
    expect(s.current).toBe(0)
    expect(s.players[0]!.turnStart).toBe(441)
    s = play(s, 'T20', 'T20', 'T20', 'T20')
    expect(s.players[0]!.remaining).toBe(201)
  })

  it('restores the start of the turn, not the start of the game, on a later bust', () => {
    let s = play(createX01(['A'], 100), 'S20', 'S20', 'S20') // 40 left, new turn
    s = play(s, 'S10', 'T20') // 30 left, then 60 > 30 -> bust
    expect(s.players[0]!.remaining).toBe(40)
  })

  it('ignores darts after the game is won', () => {
    const won = play(createX01(['A', 'B'], 40), 'D20')
    expect(play(won, 'T20')).toBe(won)
  })
})
