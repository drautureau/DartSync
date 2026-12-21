import { describe, expect, it } from 'vitest'
import type { BoardStatus } from '../boardConnection'
import { BOARD_REQUIRED_MESSAGE, canStartGame } from '../boardRequirement'

const ALL: BoardStatus[] = ['idle', 'connecting', 'connected', 'disconnected', 'error']

describe('canStartGame', () => {
  it('needs a connected board', () => {
    expect(canStartGame(['connected', 'idle'], false)).toBe(true)
    expect(canStartGame(['idle', 'connected'], false)).toBe(true)
    expect(canStartGame(['connected', 'connected'], false)).toBe(true)
  })

  it.each(ALL.filter((s) => s !== 'connected'))('is not satisfied by a board that is %s', (status) => {
    expect(canStartGame([status, status], false)).toBe(false)
  })

  it('is not satisfied by no boards at all', () => {
    expect(canStartGame([], false)).toBe(false)
  })

  it('lets a game start without a board when the development bypass is on', () => {
    expect(canStartGame([], true)).toBe(true)
    expect(canStartGame(['idle', 'error'], true)).toBe(true)
  })

  it('still accepts a connected board when the development bypass is on', () => {
    expect(canStartGame(['connected'], true)).toBe(true)
  })
})

describe('message', () => {
  it('names both supported boards', () => {
    expect(BOARD_REQUIRED_MESSAGE).toContain('Granboard')
    expect(BOARD_REQUIRED_MESSAGE).toContain('Canaveral ED 900')
  })
})
