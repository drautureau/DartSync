// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import App from '../App.vue'
import { bull, installCanvasMock, miss, outerBull, treble } from './helpers'

const m = vi.hoisted(() => ({
  hitCb: null as null | ((h: unknown) => void),
  disconnectCb: null as null | (() => void),
  connect: vi.fn(),
}))
vi.mock('granboard', () => ({ connectWebBluetooth: m.connect }))

const sdb = vi.hoisted(() => ({
  eventCb: null as null | ((e: unknown) => void),
  disconnectCb: null as null | (() => void),
  connect: vi.fn(),
}))
vi.mock('../darts/sdbConnection', () => ({ connectSdb: sdb.connect }))

let w: VueWrapper
const mountApp = () => (w = mount(App, { attachTo: document.body }))
const board = () => w.find('canvas')
const click = (p: { clientX: number; clientY: number }) => board().trigger('click', p)
const button = (text: string) => w.findAll('button').find((b) => b.text().includes(text))!
const listItems = () => w.findAll('ol li').map((li) => li.text())

async function startGame(kind: 'x01' | 'cricket', players = 1) {
  await button('New game').trigger('click')
  await w.findAll('select')[0]!.setValue(kind)
  await w.findAll('select')[1]!.setValue(players)
  await w.find('form').trigger('submit')
}

beforeEach(() => {
  installCanvasMock()
  m.hitCb = null
  m.connect.mockReset()
  sdb.eventCb = null
  sdb.disconnectCb = null
  sdb.connect.mockReset()
  sdb.connect.mockImplementation(async () => ({
    deviceName: 'SDB-BT',
    onEvent: (cb: (e: unknown) => void) => ((sdb.eventCb = cb), () => {}),
    onDisconnect: (cb: () => void) => ((sdb.disconnectCb = cb), () => {}),
    disconnect: vi.fn(async () => {}),
  }))
  m.connect.mockImplementation(async () => ({
    onHit: (cb: (h: unknown) => void) => ((m.hitCb = cb), () => {}),
    onDisconnect: (cb: () => void) => ((m.disconnectCb = cb), () => {}),
    highlightHit: vi.fn(),
    disconnect: vi.fn(async () => {}),
  }))
  Object.defineProperty(navigator, 'bluetooth', { value: {}, configurable: true })
})

afterEach(() => {
  w.unmount()
  vi.unstubAllEnvs()
  Reflect.deleteProperty(navigator, 'bluetooth')
})

describe('App free play', () => {
  it('lists throws and totals them', async () => {
    mountApp()
    await click(bull())
    await click(treble(20))
    expect(listItems()).toEqual(['T20 — 60', 'Bullseye — 50'])
    expect(w.text()).toContain('Free play: 110')
  })

  it('undoes the last dart', async () => {
    mountApp()
    expect(button('Undo').attributes('disabled')).toBeDefined()
    await click(bull())
    await click(treble(20))
    await button('Undo').trigger('click')
    expect(listItems()).toEqual(['Bullseye — 50'])
    expect(w.text()).toContain('Free play: 50')
  })

  it('does nothing when undo is pressed with no darts', async () => {
    mountApp()
    await button('Undo').trigger('click')
    expect(listItems()).toEqual([])
  })
})

describe('App 501', () => {
  it('plays darts, undoes and restarts', async () => {
    mountApp()
    await startGame('x01')
    expect(w.text()).toContain('Player 1 to throw — dart 1/3')
    await click(treble(20))
    expect(w.text()).toContain('441')
    await button('Undo').trigger('click')
    expect(w.text()).toContain('501')
    await click(treble(20))
    await button('Restart').trigger('click')
    expect(w.text()).toContain('501')
    expect(listItems()).toEqual([])
  })

  it('quits back to free play', async () => {
    mountApp()
    await startGame('x01')
    await button('Quit game').trigger('click')
    expect(button('New game').exists()).toBe(true)
    expect(w.text()).toContain('Free play')
  })
})

describe('App cricket', () => {
  it('lets a solo player close everything and then ignores more darts', async () => {
    mountApp()
    await startGame('cricket')
    for (const n of [20, 19, 18, 17, 16, 15]) await click(treble(n))
    await click(bull())
    await click(outerBull())
    expect(w.text()).toContain('Player 1 wins!')
    expect(w.find('.winner').text()).toContain('Congratulations Player 1!')
    expect(w.text()).toContain('Game over')
    const count = listItems().length
    await click(treble(20))
    expect(listItems()).toHaveLength(count)
    await button('Undo').trigger('click') // take back the winning dart
    expect(w.text()).not.toContain('wins!')
    expect(w.find('.winner').exists()).toBe(false)
  })

  it('starts a fresh game from the congratulations screen with Restart', async () => {
    mountApp()
    await startGame('cricket')
    for (const n of [20, 19, 18, 17, 16, 15]) await click(treble(n))
    await click(bull())
    await click(outerBull())
    expect(w.find('.winner').exists()).toBe(true)
    await button('Restart').trigger('click')
    expect(w.find('.winner').exists()).toBe(false)
    expect(w.text()).toContain('Player 1 to throw — dart 1/3')
    expect(listItems()).toEqual([])
  })

  it('plays again with the same game and players from the winner banner', async () => {
    mountApp()
    await startGame('cricket')
    expect(w.find('.play-again').exists()).toBe(false) // only offered once the game is over
    for (const n of [20, 19, 18, 17, 16, 15]) await click(treble(n))
    await click(bull())
    await click(outerBull())
    await w.find('.winner .play-again').trigger('click')
    expect(w.find('.winner').exists()).toBe(false)
    expect(w.text()).toContain('Player 1 to throw — dart 1/3')
    expect(listItems()).toEqual([])
    await click(treble(20)) // the new game accepts darts
    expect(listItems()).toEqual(['T20 — 60'])
  })

  it('keeps the player names when playing again', async () => {
    mountApp()
    await button('New game').trigger('click')
    await w.findAll('select')[0]!.setValue('cricket')
    await w.find('input').setValue('Ann')
    await w.find('form').trigger('submit')
    for (const n of [20, 19, 18, 17, 16, 15]) await click(treble(n))
    await click(bull())
    await click(outerBull())
    await w.find('.play-again').trigger('click')
    expect(w.text()).toContain('Ann to throw')
  })

  it('counts a miss as a dart', async () => {
    mountApp()
    await startGame('cricket', 2)
    await click(miss())
    expect(w.text()).toContain('dart 2/3')
    expect(listItems()).toEqual(['Miss — 0'])
  })
})

describe('App Granboard', () => {
  it('shows a hint when Web Bluetooth is unavailable', () => {
    Reflect.deleteProperty(navigator, 'bluetooth')
    mountApp()
    expect(w.text()).toContain('Web Bluetooth is not available')
  })

  it('connects, feeds throws into the game and disconnects', async () => {
    mountApp()
    await startGame('x01')
    await button('Connect Granboard').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('connected')
    m.hitCb!({ ring: 'triple', number: 20, multiplier: 3, score: 60 })
    await flushPromises()
    expect(w.text()).toContain('441')
    await button('Undo').trigger('click')
    expect(w.text()).toContain('501')
    await button('Disconnect').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('disconnected')
  })

  it('shows a connection error', async () => {
    m.connect.mockRejectedValueOnce(new Error('Pairing cancelled'))
    mountApp()
    await button('Connect Granboard').trigger('click')
    await flushPromises()
    expect(w.find('.error').text()).toBe('Pairing cancelled')
  })

  it('disables the connect button while connecting', async () => {
    m.connect.mockReturnValueOnce(new Promise(() => {})) // never settles
    mountApp()
    await button('Connect Granboard').trigger('click')
    expect(w.text()).toContain('connecting')
    expect(button('Connect Granboard').attributes('disabled')).toBeDefined()
  })

  it('offers to connect again after an error, and clears the error on success', async () => {
    m.connect.mockRejectedValueOnce(new Error('Pairing cancelled'))
    mountApp()
    await button('Connect Granboard').trigger('click')
    await flushPromises()
    expect(w.find('.error').exists()).toBe(true)
    expect(button('Connect Granboard').attributes('disabled')).toBeUndefined()
    await button('Connect Granboard').trigger('click')
    await flushPromises()
    expect(w.find('.error').exists()).toBe(false)
    expect(w.text()).toContain('connected')
  })

  it('offers to connect again when the board drops mid-game', async () => {
    mountApp()
    await startGame('x01')
    await button('Connect Granboard').trigger('click')
    await flushPromises()
    m.disconnectCb!()
    await flushPromises()
    expect(w.text()).toContain('disconnected')
    expect(button('Connect Granboard').exists()).toBe(true)
    await click(treble(20)) // the game keeps working with the mouse
    expect(w.text()).toContain('441')
  })
})

const T20 = { ring: 'treble', sector: 20, multiplier: 3, score: 60, label: 'T20' }

describe('App Next player', () => {
  it('is offered only during a running game', async () => {
    mountApp()
    expect(w.findAll('button').some((b) => b.text().includes('Next player'))).toBe(false)
    await startGame('x01', 2)
    expect(button('Next player').exists()).toBe(true)
  })

  it('passes the turn, keeping the scores', async () => {
    mountApp()
    await startGame('x01', 2)
    await click(treble(20))
    await button('Next player').trigger('click')
    expect(w.text()).toContain('Player 2 to throw — dart 1/3')
    expect(w.text()).toContain('441')
  })

  it('disappears once the game is won', async () => {
    mountApp()
    await startGame('cricket')
    for (const n of [20, 19, 18, 17, 16, 15]) await click(treble(n))
    await click(bull())
    await click(outerBull())
    expect(w.findAll('button').some((b) => b.text().includes('Next player'))).toBe(false)
  })

  it('can be undone without removing a dart from the throw list', async () => {
    mountApp()
    await startGame('x01', 2)
    await click(treble(20))
    await button('Next player').trigger('click')
    await button('Undo').trigger('click') // takes back the skip
    expect(w.text()).toContain('Player 1 to throw — dart 2/3')
    expect(listItems()).toEqual(['T20 — 60'])
    await button('Undo').trigger('click') // takes back the dart
    expect(listItems()).toEqual([])
    expect(w.text()).toContain('501')
  })

  it('forgets earlier steps when a new game starts', async () => {
    mountApp()
    await startGame('x01', 2)
    await button('Next player').trigger('click')
    await button('Quit game').trigger('click')
    await startGame('x01', 2)
    expect(button('Undo').attributes('disabled')).toBeDefined()
  })
})

describe('App Canaveral ED 900', () => {
  const connect = async () => {
    await button('Connect Canaveral ED 900').trigger('click')
    await flushPromises()
  }

  it('connects and shows the status', async () => {
    mountApp()
    await connect()
    expect(w.text()).toContain('Canaveral ED 900: connected')
    expect(w.text()).toContain('Granboard: idle')
    expect(button('Disconnect Canaveral ED 900').exists()).toBe(true)
  })

  it('feeds darts from the board into free play and into the game', async () => {
    mountApp()
    await connect()
    sdb.eventCb!({ kind: 'dart', hit: T20 })
    await flushPromises()
    expect(listItems()).toEqual(['T20 — 60'])
    await startGame('x01')
    sdb.eventCb!({ kind: 'dart', hit: T20 })
    await flushPromises()
    expect(w.text()).toContain('441')
  })

  it('the board\'s next-player button passes the turn in a game', async () => {
    mountApp()
    await startGame('x01', 2)
    await connect()
    sdb.eventCb!({ kind: 'next-player' })
    await flushPromises()
    expect(w.text()).toContain('Player 2 to throw')
  })

  it('ignores the next-player button outside a game', async () => {
    mountApp()
    await connect()
    sdb.eventCb!({ kind: 'next-player' })
    await flushPromises()
    expect(listItems()).toEqual([])
  })

  it('ignores repeated and invalid frames', async () => {
    mountApp()
    await connect()
    sdb.eventCb!({ kind: 'ignored' })
    sdb.eventCb!({ kind: 'invalid' })
    await flushPromises()
    expect(listItems()).toEqual([])
  })

  it('shows its own error without touching the Granboard panel', async () => {
    sdb.connect.mockRejectedValueOnce(new Error('No Services matching UUID'))
    mountApp()
    await connect()
    expect(w.findAll('.error')).toHaveLength(1)
    expect(w.find('.error').text()).toBe('No Services matching UUID')
    expect(w.text()).toContain('Granboard: idle')
  })

  it('offers to connect again after the board drops, and disconnects on request', async () => {
    mountApp()
    await connect()
    sdb.disconnectCb!()
    await flushPromises()
    expect(w.text()).toContain('Canaveral ED 900: disconnected')
    await connect()
    await button('Disconnect Canaveral ED 900').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Canaveral ED 900: disconnected')
  })

  it('works together with a Granboard connected at the same time', async () => {
    mountApp()
    await button('Connect Granboard').trigger('click')
    await connect()
    await flushPromises()
    m.hitCb!({ ring: 'double', number: 16, multiplier: 2, score: 32 })
    sdb.eventCb!({ kind: 'dart', hit: T20 })
    await flushPromises()
    expect(listItems()).toEqual(['T20 — 60', 'D16 — 32'])
  })
})

describe('App board requirement', () => {
  const hint = 'Connect a board (Granboard or Canaveral ED 900) to start a game.'
  const newGame = () => button('New game')
  const connectGranboard = async () => {
    await button('Connect Granboard').trigger('click')
    await flushPromises()
  }
  const connectCanaveral = async () => {
    await button('Connect Canaveral ED 900').trigger('click')
    await flushPromises()
  }
  const dropGranboard = async () => {
    m.disconnectCb!()
    await flushPromises()
  }
  const winCricket = async () => {
    for (const n of [20, 19, 18, 17, 16, 15]) await click(treble(n))
    await click(bull())
    await click(outerBull())
  }

  // Vitest runs as a development build, where games need no board; these tests check a production build.
  beforeEach(() => vi.stubEnv('DEV', false))

  it('does not let a game start without a board, and says why', () => {
    mountApp()
    expect(newGame().attributes('disabled')).toBeDefined()
    expect(w.find('.hint').text()).toBe(hint)
    expect(w.find('.dev-note').exists()).toBe(false)
  })

  it('still allows free play without a board', async () => {
    mountApp()
    await click(treble(20))
    expect(listItems()).toEqual(['T20 — 60'])
  })

  it('allows a game once a Granboard is connected', async () => {
    mountApp()
    await connectGranboard()
    expect(newGame().attributes('disabled')).toBeUndefined()
    expect(w.find('.hint').exists()).toBe(false)
    await startGame('x01')
    expect(w.text()).toContain('Player 1 to throw')
  })

  it('allows a game once a Canaveral ED 900 is connected', async () => {
    mountApp()
    await connectCanaveral()
    expect(newGame().attributes('disabled')).toBeUndefined()
    await startGame('cricket')
    expect(w.text()).toContain('Player 1 to throw')
  })

  it('is not satisfied while a board is still connecting or after it failed', async () => {
    m.connect.mockReturnValueOnce(new Promise(() => {}))
    sdb.connect.mockRejectedValueOnce(new Error('No Services matching UUID'))
    mountApp()
    await button('Connect Granboard').trigger('click')
    await connectCanaveral()
    expect(newGame().attributes('disabled')).toBeDefined()
    expect(w.find('.hint').exists()).toBe(true)
  })

  it('blocks starting from an open setup form when the board drops', async () => {
    mountApp()
    await connectGranboard()
    await newGame().trigger('click')
    await dropGranboard()
    expect(w.find('form button[type="submit"]').attributes('disabled')).toBeDefined()
    expect(w.find('.hint').exists()).toBe(true)
    await w.find('form').trigger('submit') // even a keyboard submit must not start a game
    expect(w.find('.scoreboard').exists()).toBe(false)
  })

  it('keeps a running game going when the board drops, but blocks Restart', async () => {
    mountApp()
    await connectGranboard()
    await startGame('x01')
    await dropGranboard()
    expect(button('Restart').attributes('disabled')).toBeDefined()
    expect(w.find('.hint').exists()).toBe(true)
    await click(treble(20)) // the game itself continues with the mouse
    expect(w.text()).toContain('441')
  })

  it('blocks Play again without a board and allows it again after reconnecting', async () => {
    mountApp()
    await connectGranboard()
    await startGame('cricket')
    await winCricket()
    await dropGranboard()
    expect(w.find('.play-again').attributes('disabled')).toBeDefined()
    await w.find('.play-again').trigger('click')
    expect(w.find('.winner').exists()).toBe(true) // still the finished game
    await connectGranboard()
    expect(w.find('.play-again').attributes('disabled')).toBeUndefined()
    await w.find('.play-again').trigger('click')
    expect(w.find('.winner').exists()).toBe(false)
  })
})

describe('App in development (npm run dev)', () => {
  const newGame = () => button('New game')

  it('lets a game start without a board, and says so', async () => {
    mountApp()
    expect(newGame().attributes('disabled')).toBeUndefined()
    expect(w.find('.hint').exists()).toBe(false)
    expect(w.find('.dev-note').text()).toContain('Development mode')
    await startGame('x01', 2)
    expect(w.text()).toContain('Player 1 to throw')
  })

  it('lets a game start with a board connected too', async () => {
    mountApp()
    await button('Connect Granboard').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Granboard: connected')
    await startGame('cricket')
    expect(w.text()).toContain('Player 1 to throw')
    m.hitCb!({ ring: 'triple', number: 20, multiplier: 3, score: 60 })
    await flushPromises()
    expect(listItems()).toEqual(['T20 — 60'])
  })

  it('allows Restart and Play again without a board', async () => {
    mountApp()
    await startGame('cricket')
    for (const n of [20, 19, 18, 17, 16, 15]) await click(treble(n))
    await click(bull())
    await click(outerBull())
    expect(w.find('.play-again').attributes('disabled')).toBeUndefined()
    await w.find('.play-again').trigger('click')
    expect(button('Restart').attributes('disabled')).toBeUndefined()
  })

  it('does not depend on anything in the URL', async () => {
    window.history.replaceState(null, '', '/?testing=0')
    try {
      mountApp()
      expect(newGame().attributes('disabled')).toBeUndefined()
    } finally {
      window.history.replaceState(null, '', '/')
    }
  })
})
