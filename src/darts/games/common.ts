/** Behaviour shared by every game: turns of three darts, who is next, and how a game ends. */
export const DARTS_PER_TURN = 3

interface Named {
  name: string
}

/** The fields every game state has. `P` is the game's player type. */
export interface GameBase<P extends Named = Named> {
  players: P[]
  /** Index of the player to throw. */
  current: number
  /** Darts already thrown in the current turn. */
  dartsInTurn: number
  /** Index of the winner, or null while the game is running. */
  winner: number | null
  /** What the scoreboard should say about the last dart (a bust, congratulations, ...). */
  message: string
}

/** The starting values of the shared fields. */
export function newGameBase<P extends Named>(players: P[]): GameBase<P> {
  return { players, current: 0, dartsInTurn: 0, winner: null, message: '' }
}

export const isOver = (state: Pick<GameBase, 'winner'>): boolean => state.winner !== null

export const currentPlayer = <S extends GameBase>(state: S): S['players'][number] => state.players[state.current]!

export const nextPlayerIndex = (state: GameBase): number => (state.current + 1) % state.players.length

/** Hand over to the next player (the same player again when playing alone). */
export function passTurn<S extends GameBase>(state: S, players: S['players'] = state.players, message = ''): S {
  return { ...state, players, current: nextPlayerIndex(state), dartsInTurn: 0, message }
}

/** A dart was thrown and the game goes on: the turn ends after the last dart of the turn. */
export function afterDart<S extends GameBase>(state: S, players: S['players']): S {
  if (state.dartsInTurn + 1 >= DARTS_PER_TURN) return passTurn(state, players)
  return { ...state, players, dartsInTurn: state.dartsInTurn + 1, message: '' }
}

/** The current player has won with this dart: the turn does not pass on. */
export function declareWinner<S extends GameBase>(state: S, players: S['players'], message: string): S {
  return { ...state, players, winner: state.current, dartsInTurn: state.dartsInTurn + 1, message }
}
