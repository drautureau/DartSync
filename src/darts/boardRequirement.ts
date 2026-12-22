import type { BoardStatus } from './boardConnection'

/** Shown wherever a game cannot be started yet. */
export const BOARD_REQUIRED_MESSAGE = 'Connect a board (Granboard or Canaveral ED 900) to start a game.'

/** A game needs a connected board, unless the development bypass lets it start without. */
export function canStartGame(board: BoardStatus, developmentBypass: boolean): boolean {
  return developmentBypass || board === 'connected'
}
