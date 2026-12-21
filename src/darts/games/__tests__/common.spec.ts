import { describe, expect, it } from 'vitest'
import {
  afterDart,
  currentPlayer,
  DARTS_PER_TURN,
  declareWinner,
  isOver,
  newGameBase,
  nextPlayerIndex,
  passTurn,
  type GameBase,
} from '../common'

/** A made-up game: proves the helpers work for any game, not just 501 and cricket. */
interface Player {
  name: string
  points: number
}
interface Game extends GameBase<Player> {
  kind: 'toy'
}

const game = (names: string[] = ['A', 'B', 'C']): Game => ({
  kind: 'toy',
  ...newGameBase(names.map((name) => ({ name, points: 0 }))),
})
const withDarts = (g: Game, dartsInTurn: number): Game => ({ ...g, dartsInTurn })

describe('shared game logic', () => {
  it('has three darts per turn', () => {
    expect(DARTS_PER_TURN).toBe(3)
  })

  describe('newGameBase', () => {
    it('starts on the first player with nothing thrown, no winner and no message', () => {
      const base = newGameBase([{ name: 'A' }])
      expect(base).toEqual({ players: [{ name: 'A' }], current: 0, dartsInTurn: 0, winner: null, message: '' })
    })
  })

  describe('isOver / currentPlayer / nextPlayerIndex', () => {
    it('is over only once there is a winner (index 0 counts)', () => {
      expect(isOver({ winner: null })).toBe(false)
      expect(isOver({ winner: 0 })).toBe(true)
      expect(isOver({ winner: 2 })).toBe(true)
    })

    it('finds the player to throw', () => {
      expect(currentPlayer({ ...game(), current: 2 }).name).toBe('C')
    })

    it('goes to the next player and wraps around', () => {
      expect(nextPlayerIndex(game())).toBe(1)
      expect(nextPlayerIndex({ ...game(), current: 2 })).toBe(0)
      expect(nextPlayerIndex(game(['Solo']))).toBe(0)
    })
  })

  describe('passTurn', () => {
    it('moves to the next player, resets the dart count and clears the message', () => {
      const s = passTurn({ ...withDarts(game(), 2), message: 'Bust!' })
      expect(s.current).toBe(1)
      expect(s.dartsInTurn).toBe(0)
      expect(s.message).toBe('')
    })

    it('can carry updated players and a message', () => {
      const players = [{ name: 'A', points: 9 }, ...game().players.slice(1)]
      const s = passTurn(game(), players, 'Bust!')
      expect(s.players[0]!.points).toBe(9)
      expect(s.message).toBe('Bust!')
    })

    it('keeps a solo player on turn', () => {
      expect(passTurn(game(['Solo'])).current).toBe(0)
    })

    it('keeps the fields of the specific game', () => {
      expect(passTurn(game()).kind).toBe('toy')
    })

    it('does not mutate the previous state', () => {
      const before = withDarts(game(), 1)
      const snapshot = structuredClone(before)
      passTurn(before)
      expect(before).toEqual(snapshot)
    })
  })

  describe('afterDart', () => {
    it('counts the dart and keeps the same player until the turn is full', () => {
      let s = game()
      for (let i = 1; i < DARTS_PER_TURN; i++) {
        s = afterDart(s, s.players)
        expect(s.current).toBe(0)
        expect(s.dartsInTurn).toBe(i)
      }
    })

    it('passes the turn after the last dart of the turn', () => {
      const s = afterDart(withDarts(game(), DARTS_PER_TURN - 1), game().players)
      expect(s.current).toBe(1)
      expect(s.dartsInTurn).toBe(0)
    })

    it('clears the message and stores the updated players', () => {
      const players = [{ name: 'A', points: 5 }, ...game().players.slice(1)]
      const s = afterDart({ ...game(), message: 'old' }, players)
      expect(s.message).toBe('')
      expect(s.players[0]!.points).toBe(5)
    })
  })

  describe('declareWinner', () => {
    it('marks the current player as the winner without passing the turn', () => {
      const s = declareWinner({ ...withDarts(game(), 1), current: 2 }, game().players, 'Well done!')
      expect(s.winner).toBe(2)
      expect(s.current).toBe(2)
      expect(s.dartsInTurn).toBe(2)
      expect(s.message).toBe('Well done!')
      expect(isOver(s)).toBe(true)
    })

    it('can declare player 0 the winner', () => {
      expect(declareWinner(game(), game().players, 'x').winner).toBe(0)
    })

    it('does not mutate the previous state', () => {
      const before = game()
      const snapshot = structuredClone(before)
      declareWinner(before, before.players, 'x')
      expect(before).toEqual(snapshot)
    })
  })
})
