import type { DartHit } from '../geometry'
import { DARTS_PER_TURN } from './x01'

/** Numbers in play; 25 is the bull. */
export const CRICKET_NUMBERS = [20, 19, 18, 17, 16, 15, 25] as const
const CLOSED = 3

export interface CricketPlayer {
  name: string
  /** Marks per number, capped at 3 (closed). */
  marks: Record<number, number>
  /** Cut-throat: points scored AGAINST you. Lowest wins. */
  score: number
}

export interface CricketState {
  kind: 'cricket'
  players: CricketPlayer[]
  current: number
  dartsInTurn: number
  winner: number | null
  message: string
}

export function createCricket(names: string[]): CricketState {
  return {
    kind: 'cricket',
    players: names.map((name) => ({
      name,
      marks: Object.fromEntries(CRICKET_NUMBERS.map((n) => [n, 0])),
      score: 0,
    })),
    current: 0,
    dartsInTurn: 0,
    winner: null,
    message: '',
  }
}

const allClosed = (p: CricketPlayer) => CRICKET_NUMBERS.every((n) => p.marks[n] === CLOSED)

/** Closed everything and has the lowest (or equal lowest) score. Alone, closing everything wins. */
function hasWon(players: CricketPlayer[], index: number): boolean {
  const me = players[index]!
  if (!allClosed(me)) return false
  return players.every((p, i) => i === index || me.score <= p.score)
}

function applyHit(players: CricketPlayer[], index: number, hit: DartHit): CricketPlayer[] {
  const number = hit.sector
  if (!(CRICKET_NUMBERS as readonly number[]).includes(number) || hit.multiplier === 0) return players

  const before = players[index]!.marks[number] ?? 0
  const closing = Math.min(CLOSED - before, hit.multiplier)
  const excess = hit.multiplier - closing
  const points = excess * number

  return players.map((p, i) => {
    if (i === index) return { ...p, marks: { ...p.marks, [number]: before + closing } }
    // Cut-throat: excess marks score against opponents who have not closed the number.
    if (points > 0 && (p.marks[number] ?? 0) < CLOSED) return { ...p, score: p.score + points }
    return p
  })
}

function congratulations(players: CricketPlayer[], index: number): string {
  const { name, score } = players[index]!
  if (players.length === 1) return `Congratulations ${name}! You closed every number and won the game!`
  return `Congratulations ${name}! You closed every number with the lowest score (${score}) and won the game!`
}

/** Give the rest of the turn away (darts that missed or bounced out). */
export function skipTurnCricket(state: CricketState): CricketState {
  if (state.winner !== null) return state
  return { ...state, current: (state.current + 1) % state.players.length, dartsInTurn: 0, message: '' }
}

export function throwCricket(state: CricketState, hit: DartHit): CricketState {
  if (state.winner !== null) return state
  const players = applyHit(state.players, state.current, hit)
  const name = players[state.current]!.name

  if (hasWon(players, state.current)) {
    return { ...state, players, winner: state.current, dartsInTurn: state.dartsInTurn + 1, message: congratulations(players, state.current) }
  }
  if (state.dartsInTurn + 1 >= DARTS_PER_TURN) {
    return { ...state, players, current: (state.current + 1) % players.length, dartsInTurn: 0, message: '' }
  }
  return { ...state, players, dartsInTurn: state.dartsInTurn + 1, message: '' }
}
