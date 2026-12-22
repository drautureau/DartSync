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
vi.mock('granboard', async (original) => ({
  ...(await original<typeof import('granboard')>()),
  connectWebBluetooth: m.connect,
}))

const relay = vi.hoisted(() => ({
  messageCb: null as null | ((m: unknown) => void),
  dropCb: null as null | (() => void),
  send: vi.fn(),
  connect: vi.fn(),
}))
vi.mock('../darts/remoteConnection', () => ({ connectRemote: relay.connect }))

const sdb = vi.hoisted(() => ({
  eventCb: null as null | ((e: unknown) => void),
  disconnectCb: null as null | (() => void),
  connect: vi.fn(),
}))
vi.mock('../darts/sdbConnection', () => ({ connectSdb: sdb.connect }))

/** The device the (fake) browser picker returns: connecting routes by its name. */
const picker = vi.hoisted(() => ({ device: { name: 'GRANBOARD' } as { name: string }, requestDevice: vi.fn() }))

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
  relay.messageCb = null
  relay.dropCb = null
  relay.send.mockReset()
  relay.connect.mockReset().mockImplementation(async () => ({
    send: relay.send,
    onMessage: (cb: (m: unknown) => void) => ((relay.messageCb = cb), () => {}),
    onDisconnect: (cb: () => void) => ((relay.dropCb = cb), () => {}),
    close: vi.fn(),
  }))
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
  picker.device = { name: 'GRANBOARD' }
  picker.requestDevice.mockReset().mockImplementation(async () => picker.device)
  Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice: picker.requestDevice }, configurable: true })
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
  it('opens one picker and shows the board name', async () => {
    mountApp()
    await button('Connect board').trigger('click')
    await flushPromises()
    expect(picker.requestDevice).toHaveBeenCalledTimes(1)
    expect(w.text()).toContain('Board: connected (Granboard)')
    expect(button('Disconnect Granboard').exists()).toBe(true)
  })

  it('shows a hint when Web Bluetooth is unavailable', () => {
    Reflect.deleteProperty(navigator, 'bluetooth')
    mountApp()
    expect(w.text()).toContain('Web Bluetooth is not available')
  })

  it('connects, feeds throws into the game and disconnects', async () => {
    mountApp()
    await startGame('x01')
    await button('Connect board').trigger('click')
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
    await button('Connect board').trigger('click')
    await flushPromises()
    expect(w.find('.error').text()).toBe('Pairing cancelled')
  })

  it('disables the connect button while connecting', async () => {
    m.connect.mockReturnValueOnce(new Promise(() => {})) // never settles
    mountApp()
    await button('Connect board').trigger('click')
    expect(w.text()).toContain('connecting')
    expect(button('Connect board').attributes('disabled')).toBeDefined()
  })

  it('offers to connect again after an error, and clears the error on success', async () => {
    m.connect.mockRejectedValueOnce(new Error('Pairing cancelled'))
    mountApp()
    await button('Connect board').trigger('click')
    await flushPromises()
    expect(w.find('.error').exists()).toBe(true)
    expect(button('Connect board').attributes('disabled')).toBeUndefined()
    await button('Connect board').trigger('click')
    await flushPromises()
    expect(w.find('.error').exists()).toBe(false)
    expect(w.text()).toContain('connected')
  })

  it('offers to connect again when the board drops mid-game', async () => {
    mountApp()
    await startGame('x01')
    await button('Connect board').trigger('click')
    await flushPromises()
    m.disconnectCb!()
    await flushPromises()
    expect(w.text()).toContain('disconnected')
    expect(button('Connect board').exists()).toBe(true)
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
  beforeEach(() => (picker.device = { name: 'SDB-BT' }))
  const connect = async () => {
    await button('Connect board').trigger('click')
    await flushPromises()
  }

  it('connects and shows the status', async () => {
    mountApp()
    await connect()
    expect(w.text()).toContain('Board: connected (Canaveral ED 900)')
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

  it('shows the connection error', async () => {
    sdb.connect.mockRejectedValueOnce(new Error('No Services matching UUID'))
    mountApp()
    await connect()
    expect(w.find('.error').text()).toBe('No Services matching UUID')
  })

  it('offers to connect again after the board drops, and disconnects on request', async () => {
    mountApp()
    await connect()
    sdb.disconnectCb!()
    await flushPromises()
    expect(w.text()).toContain('Board: disconnected')
    await connect()
    await button('Disconnect Canaveral ED 900').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Board: disconnected')
  })

  it('can switch to a Granboard after disconnecting the Canaveral', async () => {
    mountApp()
    await connect()
    await button('Disconnect Canaveral ED 900').trigger('click')
    await flushPromises()
    picker.device = { name: 'GRANBOARD' }
    await connect()
    expect(w.text()).toContain('Board: connected (Granboard)')
    m.hitCb!({ ring: 'double', number: 16, multiplier: 2, score: 32 })
    await flushPromises()
    expect(listItems()).toEqual(['D16 — 32'])
  })
})

describe('App board requirement', () => {
  const hint = 'Connect a board (Granboard or Canaveral ED 900) to start a game.'
  const newGame = () => button('New game')
  const connectGranboard = async () => {
    await button('Connect board').trigger('click')
    await flushPromises()
  }
  const connectCanaveral = async () => {
    picker.device = { name: 'SDB-BT' }
    await button('Connect board').trigger('click')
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
    mountApp()
    await button('Connect board').trigger('click')
    expect(newGame().attributes('disabled')).toBeDefined()
    expect(w.find('.hint').exists()).toBe(true)
    w.unmount()
    sdb.connect.mockRejectedValueOnce(new Error('No Services matching UUID'))
    mountApp()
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
    await button('Connect board').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Board: connected (Granboard)')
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

describe('App remote board', () => {
  const T20 = { ring: 'treble', sector: 20, multiplier: 3, score: 60, label: 'T20' }
  const choose = (label: string) => w.findAll('label').find((l) => l.text().includes(label))!.find('input').setValue()
  const asGuest = () => choose('Play a board shared')

  // A page that is not served from localhost uses a remote board.
  beforeEach(() => vi.stubGlobal('location', { hostname: 'darts.example.com' }))
  afterEach(() => vi.unstubAllGlobals())

  it('uses the local board when served from localhost, without the remote panel', () => {
    vi.stubGlobal('location', { hostname: 'localhost' })
    mountApp()
    expect(w.find('.remote-link').exists()).toBe(false)
    expect(button('Connect board').exists()).toBe(true)
  })

  it('uses a remote board when served from another host', () => {
    mountApp()
    expect(w.find('.remote-link').exists()).toBe(true)
  })

  it('shows the remote panel and keeps the local connect button when sharing', async () => {
    mountApp()
    expect(w.find('.remote-link').exists()).toBe(true)
    expect(button('Connect board').exists()).toBe(true)
    expect(button('Start sharing').exists()).toBe(true)
  })

  it('uses the configured relay address by default', async () => {
    mountApp()
    expect((w.find('.remote-link input[type="text"]').element as HTMLInputElement).value).toBe('ws://localhost:8787')
  })

  it('host: shares a room and passes on local board hits and next-player', async () => {
    mountApp()
    await button('Start sharing').trigger('click')
    await flushPromises()
    expect(relay.connect.mock.calls[0]![0]).toMatchObject({ role: 'host', server: 'ws://localhost:8787' })
    expect(w.find('.room').text()).toMatch(/[A-Z2-9]{8}/)
    await button('Connect board').trigger('click')
    await flushPromises()
    m.hitCb!({ ring: 'triple', number: 20, multiplier: 3, score: 60 })
    await flushPromises()
    expect(listItems()).toEqual(['T20 — 60']) // the host plays it too
    expect(relay.send).toHaveBeenCalledWith({ kind: 'dart', hit: expect.objectContaining({ label: 'T20' }) })
  })

  it('host: passes on the board\'s next-player button', async () => {
    picker.device = { name: 'SDB-BT' }
    mountApp()
    await button('Start sharing').trigger('click')
    await button('Connect board').trigger('click')
    await flushPromises()
    sdb.eventCb!({ kind: 'next-player' })
    expect(relay.send).toHaveBeenCalledWith({ kind: 'next-player' })
  })

  it('host: a game needs the local board, not the relay', async () => {
    vi.stubEnv('DEV', false)
    mountApp()
    await button('Start sharing').trigger('click')
    await flushPromises()
    expect(button('New game').attributes('disabled')).toBeDefined()
    await button('Connect board').trigger('click')
    await flushPromises()
    expect(button('New game').attributes('disabled')).toBeUndefined()
  })

  it('guest: hides the local board panel and plays what the host reports', async () => {
    mountApp()
    await asGuest()
    expect(w.findAll('button').some((b) => b.text() === 'Connect board')).toBe(false)
    await w.find('.remote-link input[maxlength]').setValue('abcd2345')
    await button('Join').trigger('click')
    await flushPromises()
    expect(relay.connect.mock.calls[0]![0]).toMatchObject({ role: 'guest', room: 'ABCD2345' })
    relay.messageCb!({ kind: 'dart', hit: T20 })
    await flushPromises()
    expect(listItems()).toEqual(['T20 — 60'])
    await startGame('x01', 2)
    relay.messageCb!({ kind: 'next-player' })
    await flushPromises()
    expect(w.text()).toContain('Player 2 to throw')
  })

  it('guest: a game needs the remote board, and stops being allowed when it drops', async () => {
    vi.stubEnv('DEV', false)
    mountApp()
    await asGuest()
    expect(button('New game').attributes('disabled')).toBeDefined()
    await w.find('.remote-link input[maxlength]').setValue('ABCD2345')
    await button('Join').trigger('click')
    await flushPromises()
    expect(button('New game').attributes('disabled')).toBeUndefined()
    relay.dropCb!()
    await flushPromises()
    expect(button('New game').attributes('disabled')).toBeDefined()
  })

  it('guest: shows why joining failed', async () => {
    mountApp()
    await asGuest()
    await w.find('.remote-link input[maxlength]').setValue('nope')
    await button('Join').trigger('click')
    expect(w.find('.error').text()).toContain('8-character')
    relay.connect.mockRejectedValueOnce(new Error('room is full'))
    await w.find('.remote-link input[maxlength]').setValue('ABCD2345')
    await button('Join').trigger('click')
    await flushPromises()
    expect(w.find('.error').text()).toBe('room is full')
  })

  it('leaves the relay when the role changes', async () => {
    mountApp()
    await button('Start sharing').trigger('click')
    await flushPromises()
    expect(w.find('.room').exists()).toBe(true)
    await choose('Play a board shared')
    await flushPromises()
    expect(button('Join').exists()).toBe(true)
    expect(w.find('.room').exists()).toBe(false)
  })
})
