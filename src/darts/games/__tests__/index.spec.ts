import { describe, expect, it } from 'vitest'
import { GAMES, newGame, throwDart } from '..'
import { dart } from './helpers'

describe('games index', () => {
  it('creates a 501 game', () => {
    const g = newGame('x01', ['A', 'B'])
    expect(g.kind).toBe('x01')
    expect(g.players).toHaveLength(2)
  })

  it('creates a cricket game for 4 players', () => {
    const g = newGame('cricket', ['A', 'B', 'C', 'D'])
    expect(g.kind).toBe('cricket')
    expect(g.players).toHaveLength(4)
  })

  it.each([
    ['x01', []],
    ['x01', ['A', 'B', 'C']],
    ['cricket', []],
    ['cricket', ['A', 'B', 'C', 'D', 'E']],
  ] as const)('rejects %s with %j players', (kind, names) => {
    expect(() => newGame(kind, [...names])).toThrow(RangeError)
  })

  it('declares the player limits', () => {
    expect(GAMES.x01).toMatchObject({ minPlayers: 1, maxPlayers: 2 })
    expect(GAMES.cricket).toMatchObject({ minPlayers: 1, maxPlayers: 4 })
  })

  it('dispatches darts to the matching engine', () => {
    const x01 = throwDart(newGame('x01', ['A']), dart('T20'))
    expect(x01.kind === 'x01' && x01.players[0]!.remaining).toBe(441)
    const cricket = throwDart(newGame('cricket', ['A']), dart('T20'))
    expect(cricket.kind === 'cricket' && cricket.players[0]!.marks[20]).toBe(3)
  })
})
