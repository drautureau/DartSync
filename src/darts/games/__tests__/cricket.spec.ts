import { describe, expect, it } from 'vitest'
import { createCricket, CRICKET_NUMBERS, throwCricket, type CricketState } from '../cricket'
import { throwAll } from './helpers'

const play = (s: CricketState, ...codes: string[]) => throwAll(s, codes, throwCricket)
const closeAll = (marks: Record<number, number>, except: number[] = []) =>
  Object.fromEntries(CRICKET_NUMBERS.map((n) => [n, except.includes(n) ? 2 : 3])) as typeof marks

function setup(patch: (s: CricketState) => void, names = ['A', 'B']) {
  const s = structuredClone(createCricket(names))
  patch(s)
  return s
}

describe('cricket cut throat', () => {
  it('adds marks by multiplier and closes at three', () => {
    const s = play(createCricket(['A', 'B']), 'S20', 'D20')
    expect(s.players[0]!.marks[20]).toBe(3)
    expect(s.players[0]!.score).toBe(0)
    expect(s.players[1]!.score).toBe(0)
  })

  it('closes a number with a treble', () => {
    expect(play(createCricket(['A', 'B']), 'T19').players[0]!.marks[19]).toBe(3)
  })

  it('scores excess marks against opponents who have not closed the number', () => {
    const s = play(createCricket(['A', 'B', 'C']), 'T20', 'T20') // second treble: 3 excess marks = 60
    expect(s.players[0]!.score).toBe(0)
    expect(s.players[1]!.score).toBe(60)
    expect(s.players[2]!.score).toBe(60)
  })

  it('does not score against opponents who closed the number', () => {
    const s = setup((g) => (g.players[1]!.marks[20] = 3))
    const after = play(s, 'T20', 'S20') // 3 marks close it, then 1 excess
    expect(after.players[1]!.score).toBe(0)
  })

  it('does not score when everyone has closed the number', () => {
    const s = setup((g) => {
      g.players[0]!.marks[20] = 3
      g.players[1]!.marks[20] = 3
    })
    expect(play(s, 'T20').players.map((p) => p.score)).toEqual([0, 0])
  })

  it('splits marks between closing and scoring', () => {
    const s = setup((g) => (g.players[0]!.marks[18] = 2))
    const after = play(s, 'T18') // 1 closes, 2 excess = 36
    expect(after.players[0]!.marks[18]).toBe(3)
    expect(after.players[1]!.score).toBe(36)
  })

  it('treats the outer bull as 1 mark and the bullseye as 2', () => {
    const s = play(createCricket(['A', 'B']), 'OB', 'BULL')
    expect(s.players[0]!.marks[25]).toBe(3)
    expect(s.players[1]!.score).toBe(0)
    const more = play(s, 'M', 'BULL')
    expect(more.players[1]!.score).toBe(0) // turn passed, next player's dart
  })

  it('scores bull excess as 25 per mark', () => {
    const s = setup((g) => (g.players[0]!.marks[25] = 3))
    expect(play(s, 'BULL').players[1]!.score).toBe(50)
  })

  it('ignores numbers below 15 and misses', () => {
    const s = play(createCricket(['A', 'B']), 'T14', 'M', 'D1')
    expect(s.players[0]!.marks).toEqual(createCricket(['A']).players[0]!.marks)
    expect(s.players[1]!.score).toBe(0)
  })

  it('passes the turn after three darts, cycling up to 4 players', () => {
    let s = createCricket(['A', 'B', 'C', 'D'])
    const seen: number[] = []
    for (let i = 0; i < 5; i++) {
      s = play(s, 'M', 'M', 'M')
      seen.push(s.current)
    }
    expect(seen).toEqual([1, 2, 3, 0, 1])
  })

  it('does not win when all closed but another player has a lower score', () => {
    const s = setup((g) => {
      g.players[0]!.marks = closeAll({}, [20])
      g.players[0]!.score = 100
    })
    const after = play(s, 'S20')
    expect(after.players[0]!.marks[20]).toBe(3)
    expect(after.winner).toBeNull()
  })

  it('wins when all closed with the lowest score', () => {
    const s = setup((g) => {
      g.players[0]!.marks = closeAll({}, [20])
      g.players[1]!.score = 40
    })
    expect(play(s, 'S20').winner).toBe(0)
  })

  it('wins when all closed with a tied lowest score', () => {
    const s = setup((g) => (g.players[0]!.marks = closeAll({}, [20])))
    expect(play(s, 'S20').winner).toBe(0)
  })

  it('lets a single player win by closing everything', () => {
    let s = createCricket(['Solo'])
    s = play(s, 'T20', 'T19', 'T18', 'T17', 'T16', 'T15', 'D25')
    expect(s.winner).toBeNull()
    s = play(s, 'OB') // 25 mark 3 of 3? D25 = 2 marks + OB = 3
    expect(s.winner).toBe(0)
  })

  it('ignores darts after the game is won', () => {
    const s = setup((g) => (g.players[0]!.marks = closeAll({}, [20])))
    const won = play(s, 'S20')
    expect(play(won, 'T20')).toBe(won)
  })
})
