import { describe, expect, it } from 'vitest'
import type { BoardStatus } from '../boardConnection'
import { BOARD_REQUIRED_MESSAGE, canStartGame } from '../boardRequirement'

const ALL: BoardStatus[] = ['idle', 'connecting', 'connected', 'disconnected', 'error']

describe('canStartGame', () => {
  it('needs a connected board', () => {
    expect(canStartGame('connected', false)).toBe(true)
  })

  it.each(ALL.filter((s) => s !== 'connected'))('is not satisfied by a board that is %s', (status) => {
    expect(canStartGame(status, false)).toBe(false)
  })

  it.each(ALL)('lets a game start when the development bypass is on and the board is %s', (status) => {
    expect(canStartGame(status, true)).toBe(true)
  })
})

describe('message', () => {
  it('names both supported boards', () => {
    expect(BOARD_REQUIRED_MESSAGE).toContain('Granboard')
    expect(BOARD_REQUIRED_MESSAGE).toContain('Canaveral ED 900')
  })
})
