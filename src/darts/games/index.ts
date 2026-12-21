import type { DartHit } from '../geometry'
import { createCricket, skipTurnCricket, throwCricket, type CricketState } from './cricket'
import { createX01, skipTurnX01, throwX01, type X01State } from './x01'

export type GameKind = 'x01' | 'cricket'
export type GameState = X01State | CricketState

export const GAMES: Record<GameKind, { title: string; minPlayers: number; maxPlayers: number }> = {
  x01: { title: '501 double out', minPlayers: 1, maxPlayers: 2 },
  cricket: { title: 'Cricket cut throat', minPlayers: 1, maxPlayers: 4 },
}

export function newGame(kind: GameKind, names: string[]): GameState {
  const { minPlayers, maxPlayers } = GAMES[kind]
  if (names.length < minPlayers || names.length > maxPlayers) {
    throw new RangeError(`${GAMES[kind].title} needs ${minPlayers}-${maxPlayers} players`)
  }
  return kind === 'x01' ? createX01(names) : createCricket(names)
}

export function throwDart(state: GameState, hit: DartHit): GameState {
  return state.kind === 'x01' ? throwX01(state, hit) : throwCricket(state, hit)
}

/** The player gives the rest of their turn away, e.g. after darts that missed the board. */
export function skipTurn(state: GameState): GameState {
  return state.kind === 'x01' ? skipTurnX01(state) : skipTurnCricket(state)
}

export type { CricketState, X01State }
