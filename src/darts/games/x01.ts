import type { DartHit } from '../geometry'
import { afterDart, currentPlayer, declareWinner, isOver, newGameBase, passTurn, type GameBase } from './common'

export interface X01Player {
  name: string
  remaining: number
  /** Remaining score at the start of the current turn, restored on a bust. */
  turnStart: number
}

export interface X01State extends GameBase<X01Player> {
  kind: 'x01'
}

export const X01_START = 501

export function createX01(names: string[], start = X01_START): X01State {
  return { kind: 'x01', ...newGameBase(names.map((name) => ({ name, remaining: start, turnStart: start }))) }
}

/** A new turn has just begun: remember the score to go back to on a bust. */
function withTurnStart(state: X01State): X01State {
  if (state.dartsInTurn !== 0) return state
  const players = state.players.map((p, i) => (i === state.current ? { ...p, turnStart: p.remaining } : p))
  return { ...state, players }
}

function withPlayer(players: X01Player[], index: number, patch: Partial<X01Player>): X01Player[] {
  return players.map((p, i) => (i === index ? { ...p, ...patch } : p))
}

/** Give the rest of the turn away (darts that missed or bounced out). Never a bust, never scores. */
export function skipTurnX01(state: X01State): X01State {
  return isOver(state) ? state : withTurnStart(passTurn(state))
}

/** Apply one dart. Double out: a game must finish exactly on a double (the bullseye counts). */
export function throwX01(state: X01State, hit: DartHit): X01State {
  if (isOver(state)) return state
  const player = currentPlayer(state)
  const left = player.remaining - hit.score
  const isDouble = hit.multiplier === 2

  if (left < 0 || left === 1 || (left === 0 && !isDouble)) {
    const players = withPlayer(state.players, state.current, { remaining: player.turnStart })
    return withTurnStart(passTurn(state, players, `Bust! ${player.name} is back to ${player.turnStart}`))
  }

  const players = withPlayer(state.players, state.current, { remaining: left })
  if (left === 0) {
    return declareWinner(state, players, `Congratulations ${player.name}! You checked out on ${hit.label} and won the game!`)
  }
  return withTurnStart(afterDart(state, players))
}
