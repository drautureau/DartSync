import type { DartHit } from '../geometry'

export interface X01Player {
  name: string
  remaining: number
  /** Remaining score at the start of the current turn, restored on a bust. */
  turnStart: number
}

export interface X01State {
  kind: 'x01'
  players: X01Player[]
  current: number
  dartsInTurn: number
  winner: number | null
  message: string
}

export const X01_START = 501
export const DARTS_PER_TURN = 3

export function createX01(names: string[], start = X01_START): X01State {
  return {
    kind: 'x01',
    players: names.map((name) => ({ name, remaining: start, turnStart: start })),
    current: 0,
    dartsInTurn: 0,
    winner: null,
    message: '',
  }
}

function endTurn(state: X01State, players: X01Player[], message: string): X01State {
  const current = (state.current + 1) % players.length
  const next = players.map((p, i) => (i === current ? { ...p, turnStart: p.remaining } : p))
  return { ...state, players: next, current, dartsInTurn: 0, message }
}

function withPlayer(players: X01Player[], index: number, patch: Partial<X01Player>): X01Player[] {
  return players.map((p, i) => (i === index ? { ...p, ...patch } : p))
}

/** Give the rest of the turn away (darts that missed or bounced out). Never a bust, never scores. */
export function skipTurnX01(state: X01State): X01State {
  if (state.winner !== null) return state
  return endTurn(state, state.players, '')
}

/** Apply one dart. Double out: a game must finish exactly on a double (the bullseye counts). */
export function throwX01(state: X01State, hit: DartHit): X01State {
  if (state.winner !== null) return state
  const player = state.players[state.current]!
  const left = player.remaining - hit.score
  const isDouble = hit.multiplier === 2

  if (left < 0 || left === 1 || (left === 0 && !isDouble)) {
    const players = withPlayer(state.players, state.current, { remaining: player.turnStart })
    return endTurn(state, players, `Bust! ${player.name} is back to ${player.turnStart}`)
  }

  const players = withPlayer(state.players, state.current, { remaining: left })
  if (left === 0) {
    return { ...state, players, winner: state.current, dartsInTurn: state.dartsInTurn + 1, message: `Congratulations ${player.name}! You checked out on ${hit.label} and won the game!` }
  }
  if (state.dartsInTurn + 1 >= DARTS_PER_TURN) return endTurn(state, players, '')
  return { ...state, players, dartsInTurn: state.dartsInTurn + 1, message: '' }
}
