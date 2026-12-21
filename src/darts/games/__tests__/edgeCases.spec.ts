import { describe, expect, it } from 'vitest'
import { createCricket, CRICKET_NUMBERS, throwCricket, type CricketState } from '../cricket'
import { createX01, throwX01, type X01State } from '../x01'
import { dart, throwAll } from './helpers'

const x01 = (s: X01State, ...codes: string[]) => throwAll(s, codes, throwX01)
const cricket = (s: CricketState, ...codes: string[]) => throwAll(s, codes, throwCricket)

const openCricket = (names: string[], patch: (s: CricketState) => void = () => {}) => {
  const s = structuredClone(createCricket(names))
  patch(s)
  return s
}
const allClosedExcept = (s: CricketState, player: number, ...open: number[]) => {
  for (const n of CRICKET_NUMBERS) s.players[player]!.marks[n] = open.includes(n) ? 0 : 3
}

describe('501 edge cases', () => {
  describe('checkout', () => {
    it('checks out on D1 from exactly 2', () => {
      expect(x01(createX01(['A'], 2), 'D1').winner).toBe(0)
    })

    it('busts on S1 from 2 (leaves 1), then D1 would have won', () => {
      const s = x01(createX01(['A'], 2), 'S1')
      expect(s.winner).toBeNull()
      expect(s.players[0]!.remaining).toBe(2)
    })

    it('busts on D1 from 3 (leaves 1)', () => {
      expect(x01(createX01(['A', 'B'], 3), 'D1').players[0]!.remaining).toBe(3)
    })

    it('finishes in one turn with a setup dart: S1 then D1 from 3', () => {
      const s = x01(createX01(['A'], 3), 'S1', 'D1')
      expect(s.winner).toBe(0)
      expect(s.players[0]!.remaining).toBe(0)
    })

    it('finishes on the third dart and keeps the winner as the current player', () => {
      const notYet = x01(createX01(['A', 'B'], 100), 'S20', 'S20', 'D20')
      expect(notYet.players[0]!.remaining).toBe(20) // 100-20-20-40: not a finish
      const win = x01(createX01(['A', 'B'], 80), 'S20', 'S20', 'D20')
      expect(win.winner).toBe(0)
      expect(win.current).toBe(0) // the turn does not pass to B
      expect(win.dartsInTurn).toBe(3)
    })

    it('lets the second player win', () => {
      let s = x01(createX01(['A', 'B'], 40), 'M', 'M', 'M')
      s = x01(s, 'D20')
      expect(s.winner).toBe(1)
      expect(s.message).toBe('Congratulations B! You checked out on D20 and won the game!')
    })

    it('checks out the 170 maximum finish: T20, T20, BULL', () => {
      expect(x01(createX01(['A'], 170), 'T20', 'T20', 'BULL').winner).toBe(0)
    })

    it('does not finish 50 with two outer bulls: the second 25 reaches 0 on a single, a bust', () => {
      const s = x01(createX01(['A', 'B'], 50), 'OB', 'OB')
      expect(s.winner).toBeNull() // 25, then 0 on a single: bust
      expect(s.players[0]!.remaining).toBe(50)
    })
  })

  describe('busts', () => {
    it('resets the dart counter and passes the turn on a bust mid-turn', () => {
      const s = x01(createX01(['A', 'B'], 40), 'S10', 'T20')
      expect(s.dartsInTurn).toBe(0)
      expect(s.current).toBe(1)
      expect(s.players[0]!.remaining).toBe(40)
    })

    it('a bust on the first dart still costs the whole turn', () => {
      const s = x01(createX01(['A', 'B'], 30), 'T20')
      expect(s.current).toBe(1)
      expect(s.players[0]!.remaining).toBe(30)
    })

    it('busting down to 1 with a treble is a bust too', () => {
      expect(x01(createX01(['A', 'B'], 61), 'T20').players[0]!.remaining).toBe(61)
    })

    it('a player can bust several turns in a row without losing score', () => {
      let s = createX01(['A'], 10)
      for (let i = 0; i < 3; i++) s = x01(s, 'T20')
      expect(s.players[0]!.remaining).toBe(10)
    })
  })

  describe('turn tracking across two players', () => {
    it("restores each player's own turn start on a bust", () => {
      let s = x01(createX01(['A', 'B'], 100), 'T20', 'M', 'M') // A: 40 left
      s = x01(s, 'S20', 'S20', 'M') // B: 60 left
      expect(s.players.map((p) => p.remaining)).toEqual([40, 60])
      s = x01(s, 'T20') // A busts (60 > 40): back to 40
      expect(s.players[0]!.remaining).toBe(40)
      s = x01(s, 'T20') // B busts too? 60-60=0 on a treble: bust, back to 60
      expect(s.players[1]!.remaining).toBe(60)
    })

    it('starts a new turn with the correct turn start after three clean darts', () => {
      let s = x01(createX01(['A', 'B'], 501), 'T20', 'T20', 'T20')
      expect(s.players[1]!.turnStart).toBe(501)
      s = x01(s, 'S1', 'S1', 'S1')
      expect(s.players[0]!.turnStart).toBe(321)
    })
  })

  it('never mutates the previous state (undo relies on this)', () => {
    const before = createX01(['A', 'B'])
    const snapshot = structuredClone(before)
    x01(before, 'T20', 'T20', 'T20', 'S1')
    expect(before).toEqual(snapshot)
  })

  it('keeps names and player count unchanged through a whole game', () => {
    const s = x01(createX01(['Ann', 'Bob'], 40), 'S1', 'S1', 'S1', 'D20')
    expect(s.players.map((p) => p.name)).toEqual(['Ann', 'Bob'])
  })
})

describe('cricket edge cases', () => {
  describe('marks', () => {
    it('never exceeds 3 marks however many darts hit a number', () => {
      const s = cricket(openCricket(['A']), 'T20', 'T20', 'T20', 'T20', 'T20', 'T20')
      expect(s.players[0]!.marks[20]).toBe(3)
    })

    it('adds one mark per single across turns', () => {
      let s = cricket(openCricket(['A', 'B']), 'S20', 'M', 'M')
      s = cricket(s, 'M', 'M', 'M') // B's turn
      s = cricket(s, 'S20', 'M', 'M')
      expect(s.players[0]!.marks[20]).toBe(2)
    })

    it('counts the exact excess: 2 marks + D20 closes with 1 mark left over = 20 points', () => {
      const s = openCricket(['A', 'B'], (g) => (g.players[0]!.marks[20] = 2))
      expect(cricket(s, 'D20').players[1]!.score).toBe(20)
    })

    it('gives no points when a double exactly closes the number (1 mark + D20)', () => {
      const s = openCricket(['A', 'B'], (g) => (g.players[0]!.marks[20] = 1))
      const after = cricket(s, 'D20')
      expect(after.players[0]!.marks[20]).toBe(3)
      expect(after.players[1]!.score).toBe(0)
    })

    it('scores the bull at 25 per excess mark: outer bull on a closed bull', () => {
      const s = openCricket(['A', 'B'], (g) => (g.players[0]!.marks[25] = 3))
      expect(cricket(s, 'OB').players[1]!.score).toBe(25)
    })

    it('splits a bullseye on a bull with 2 marks: 1 closes, 1 scores 25', () => {
      const s = openCricket(['A', 'B'], (g) => (g.players[0]!.marks[25] = 2))
      const after = cricket(s, 'BULL')
      expect(after.players[0]!.marks[25]).toBe(3)
      expect(after.players[1]!.score).toBe(25)
    })

    it('does not touch numbers below 15 or the thrower\'s own score', () => {
      const s = cricket(openCricket(['A', 'B']), 'T14', 'T10', 'D1')
      expect(s.players.map((p) => p.score)).toEqual([0, 0])
      expect(s.players[0]!.marks).toEqual(createCricket(['A']).players[0]!.marks)
    })
  })

  describe('cut-throat scoring with several players', () => {
    it('charges only the players who have not closed the number', () => {
      const s = openCricket(['A', 'B', 'C', 'D'], (g) => {
        g.players[0]!.marks[19] = 3
        g.players[1]!.marks[19] = 3 // closed: immune
        g.players[2]!.marks[19] = 2 // open
      })
      const after = cricket(s, 'T19') // all 3 marks are excess = 57
      expect(after.players.map((p) => p.score)).toEqual([0, 0, 57, 57])
    })

    it('charges an opponent with 2 of 3 marks (still open)', () => {
      const s = openCricket(['A', 'B'], (g) => {
        g.players[0]!.marks[16] = 3
        g.players[1]!.marks[16] = 2
      })
      expect(cricket(s, 'S16').players[1]!.score).toBe(16)
    })

    it('charges nobody when every opponent has closed the number', () => {
      const s = openCricket(['A', 'B', 'C'], (g) => {
        for (const p of g.players) p.marks[17] = 3
      })
      expect(cricket(s, 'T17').players.map((p) => p.score)).toEqual([0, 0, 0])
    })

    it('accumulates points over several darts and turns', () => {
      const s = openCricket(['A', 'B'], (g) => (g.players[0]!.marks[20] = 3))
      const after = cricket(s, 'S20', 'D20', 'T20') // 1+2+3 = 6 marks x 20
      expect(after.players[1]!.score).toBe(120)
    })

    it('rotates through 3 players in order and wraps back to the first', () => {
      let s = cricket(openCricket(['A', 'B', 'C']), 'M', 'M', 'M')
      expect(s.current).toBe(1)
      s = cricket(s, 'M', 'M', 'M')
      expect(s.current).toBe(2)
      s = cricket(s, 'M', 'M', 'M')
      expect(s.current).toBe(0)
    })
  })

  describe('winning', () => {
    it('keeps the winner as the current player and does not pass the turn', () => {
      const s = openCricket(['A', 'B'], (g) => allClosedExcept(g, 0, 20))
      const won = cricket(s, 'T20')
      expect(won.winner).toBe(0)
      expect(won.current).toBe(0)
    })

    it('has not won with all closed but a higher score than a rival with open numbers', () => {
      const s = openCricket(['A', 'B'], (g) => {
        allClosedExcept(g, 0, 20)
        g.players[0]!.score = 50
        g.players[1]!.score = 30
      })
      expect(cricket(s, 'S20', 'M', 'M').winner).toBeNull()
    })

    it('wins back by scoring on closed numbers until the score is lowest', () => {
      const s = openCricket(['A', 'B'], (g) => {
        allClosedExcept(g, 0) // A has closed everything
        g.players[0]!.score = 50
        g.players[1]!.score = 30
      })
      const afterOne = cricket(s, 'S20') // +20 against B: 50 vs 50 -> tie, A wins
      expect(afterOne.players[1]!.score).toBe(50)
      expect(afterOne.winner).toBe(0)
    })

    it('does not give a win to the lowest score if they have not closed everything', () => {
      const s = openCricket(['A', 'B'], (g) => {
        g.players[1]!.marks[20] = 0
        g.players[0]!.score = 100
        g.players[1]!.score = 0
      })
      expect(cricket(s, 'S20').winner).toBeNull()
    })

    it('with three players needs the lowest or tied-lowest of all, not just of one rival', () => {
      const s = openCricket(['A', 'B', 'C'], (g) => {
        allClosedExcept(g, 0, 20)
        g.players[0]!.score = 40
        g.players[1]!.score = 40
        g.players[2]!.score = 20
      })
      expect(cricket(s, 'S20').winner).toBeNull() // C is lower
    })

    it('a solo player never accrues points, however many excess marks', () => {
      let s = openCricket(['Solo'], (g) => (g.players[0]!.marks[20] = 3))
      s = cricket(s, 'T20', 'T20', 'T20')
      expect(s.players[0]!.score).toBe(0)
    })
  })

  it('never mutates the previous state (undo relies on this)', () => {
    const before = openCricket(['A', 'B'], (g) => (g.players[0]!.marks[20] = 3))
    const snapshot = structuredClone(before)
    cricket(before, 'T20', 'T19', 'D18', 'BULL')
    expect(before).toEqual(snapshot)
  })

  it('scores a miss as a dart that changes nothing but the dart count', () => {
    const before = openCricket(['A', 'B'])
    const after = throwCricket(before, dart('M'))
    expect(after.dartsInTurn).toBe(1)
    expect(after.players).toEqual(before.players)
  })
})

describe('congratulations message', () => {
  it('501: names the winner and the finishing dart', () => {
    expect(x01(createX01(['Ann', 'Bob'], 40), 'D20').message).toBe(
      'Congratulations Ann! You checked out on D20 and won the game!',
    )
  })

  it('501: mentions the bullseye when it is the finish', () => {
    expect(x01(createX01(['Ann'], 50), 'BULL').message).toContain('checked out on Bullseye')
  })

  it('501: has no congratulations while the game is running or after a bust', () => {
    expect(x01(createX01(['Ann', 'Bob'], 40), 'S10').message).toBe('')
    expect(x01(createX01(['Ann', 'Bob'], 40), 'T20').message).toMatch(/^Bust!/)
  })

  it('cricket solo: congratulates for closing every number', () => {
    const s = openCricket(['Solo'], (g) => allClosedExcept(g, 0, 20))
    expect(cricket(s, 'T20').message).toBe('Congratulations Solo! You closed every number and won the game!')
  })

  it('cricket with rivals: includes the winning score', () => {
    const s = openCricket(['Ann', 'Bob'], (g) => {
      allClosedExcept(g, 0, 20)
      g.players[0]!.score = 15
      g.players[1]!.score = 40
    })
    expect(cricket(s, 'T20').message).toBe(
      'Congratulations Ann! You closed every number with the lowest score (15) and won the game!',
    )
  })

  it('keeps the winning message when later darts are ignored', () => {
    const won = x01(createX01(['Ann'], 40), 'D20')
    expect(x01(won, 'T20').message).toBe(won.message)
  })
})
