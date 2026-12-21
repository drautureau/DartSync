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
