// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import type { GranboardClient } from 'granboard'
import { kindOf, useBoard, type BoardDeps, type PickedDevice } from '../useBoard'
import type { SdbClient } from '../sdbConnection'
import type { SdbEvent } from '../sdb'
import type { DartHit } from '../geometry'

const t20: DartHit = { ring: 'treble', sector: 20, multiplier: 3, score: 60, label: 'T20' }
const granHit = (ring: string, number: number | null, multiplier: number, score: number) => ({
  id: 'X', ring, number, multiplier, score, code: '', raw: new Uint8Array(),
})

const GRANBOARD: PickedDevice = { name: 'GRANBOARD' }
const ED900: PickedDevice = { name: 'SDB-BT' }

function fakeGranboard() {
  const l = { hit: null as null | ((h: unknown) => void), disconnect: null as null | (() => void) }
  const off = { hit: vi.fn(), disconnect: vi.fn() }
  const highlight = vi.fn()
  const close = vi.fn(async () => {})
  const client = {
    onHit: (cb: (h: unknown) => void) => ((l.hit = cb), off.hit),
    onDisconnect: (cb: () => void) => ((l.disconnect = cb), off.disconnect),
    // a real async wrapper: Vitest handles the promises of mocks itself, which would hide unhandled rejections
    highlightHit: async (h: unknown) => {
      await highlight(h)
    },
    disconnect: close,
  }
  return { client: client as unknown as GranboardClient, l, off, highlight, close }
}

function fakeSdb() {
  const l = { event: null as null | ((e: SdbEvent) => void), disconnect: null as null | (() => void) }
  const off = { event: vi.fn(), disconnect: vi.fn() }
  const close = vi.fn(async () => {})
  const client: SdbClient = {
    deviceName: 'SDB-BT',
    onEvent: (cb) => ((l.event = cb), off.event),
    onDisconnect: (cb) => ((l.disconnect = cb), off.disconnect),
    disconnect: close,
  }
  return { client, l, off, close }
}

function setup(over: Partial<{ device: PickedDevice; granboard: ReturnType<typeof fakeGranboard>; sdb: ReturnType<typeof fakeSdb> }> = {}) {
  const granboard = over.granboard ?? fakeGranboard()
  const sdb = over.sdb ?? fakeSdb()
  const deps: BoardDeps = {
    pick: vi.fn(async () => over.device ?? GRANBOARD),
    openGranboard: vi.fn(async () => granboard.client),
    openSdb: vi.fn(async () => sdb.client),
  }
  const onHit = vi.fn()
  const onNextPlayer = vi.fn()
  let api!: ReturnType<typeof useBoard>
  const w = mount(
    defineComponent({
      setup() {
        api = useBoard({ onHit, onNextPlayer }, deps)
        return () => null
      },
    }),
  )
  return { api, w, deps, granboard, sdb, onHit, onNextPlayer }
}

beforeEach(() => {
  Object.defineProperty(navigator, 'bluetooth', { value: {}, configurable: true })
})
afterEach(() => {
  Reflect.deleteProperty(navigator, 'bluetooth')
})

/** Collect promise rejections nobody handled while `fn` runs. */
async function collectUnhandled(fn: () => unknown) {
  const seen: unknown[] = []
  const onRejection = (e: unknown) => void seen.push(e)
  process.on('unhandledRejection', onRejection)
  try {
    await fn()
    await flushPromises()
    await new Promise((r) => setTimeout(r, 0))
  } finally {
    process.off('unhandledRejection', onRejection)
  }
  return seen
}

describe('kindOf', () => {
  it.each([['SDB-BT'], ['SDB'], ['SDB-BT-1234']])('treats %s as a Canaveral/SDB board', (name) => {
    expect(kindOf({ name })).toBe('canaveral')
  })
  it.each([['GRANBOARD'], ['Granboard 3s'], ['sdb-bt'], ['My SDB']])('treats %s as a Granboard', (name) => {
    expect(kindOf({ name })).toBe('granboard')
  })
  it('treats a device without a name as a Granboard (it matched the Granboard service)', () => {
    expect(kindOf({})).toBe('granboard')
  })
})

describe('useBoard: state', () => {
  it('reports Web Bluetooth support, starts idle with no board', () => {
    const { api } = setup()
    expect(api.supported).toBe(true)
    expect(api.status.value).toBe('idle')
    expect(api.boardName.value).toBeNull()
    Reflect.deleteProperty(navigator, 'bluetooth')
    expect(setup().api.supported).toBe(false)
  })

  it('is "connecting" while the connection is pending', async () => {
    let resolve!: (d: PickedDevice) => void
    const { api, deps } = setup()
    deps.pick = vi.fn(() => new Promise<PickedDevice>((r) => (resolve = r)))
    const pending = api.connect()
    expect(api.status.value).toBe('connecting')
    resolve(GRANBOARD)
    await pending
    expect(api.status.value).toBe('connected')
  })
})

describe('useBoard: one picker, two boards', () => {
  it('opens a Granboard for a Granboard device', async () => {
    const { api, deps } = setup({ device: GRANBOARD })
    await api.connect()
    expect(deps.openGranboard).toHaveBeenCalledWith(GRANBOARD)
    expect(deps.openSdb).not.toHaveBeenCalled()
    expect(api.status.value).toBe('connected')
    expect(api.boardName.value).toBe('Granboard')
  })

  it('opens an SDB connection for a Canaveral device', async () => {
    const { api, deps } = setup({ device: ED900 })
    await api.connect()
    expect(deps.openSdb).toHaveBeenCalledWith(ED900)
    expect(deps.openGranboard).not.toHaveBeenCalled()
    expect(api.boardName.value).toBe('Canaveral ED 900')
  })

  it('switches boards: connecting again closes the previous board first', async () => {
    const { api, deps, granboard, sdb } = setup({ device: GRANBOARD })
    await api.connect()
    deps.pick = vi.fn(async () => ED900)
    await api.connect()
    expect(granboard.close).toHaveBeenCalled()
    expect(granboard.off.hit).toHaveBeenCalled()
    expect(api.boardName.value).toBe('Canaveral ED 900')
    expect(sdb.l.event).not.toBeNull()
  })
})

describe('useBoard: Granboard hits', () => {
  it('forwards hits as DartHits and lights the segment', async () => {
    const { api, onHit, granboard } = setup()
    await api.connect()
    granboard.l.hit!(granHit('triple', 20, 3, 60))
    expect(onHit).toHaveBeenCalledWith(expect.objectContaining({ label: 'T20', score: 60 }))
    expect(granboard.highlight).toHaveBeenCalledTimes(1)
  })

  it('does not forward the Granboard reset button', async () => {
    const { api, onHit, onNextPlayer, granboard } = setup()
    await api.connect()
    granboard.l.hit!(granHit('button', null, 0, 0))
    expect(onHit).not.toHaveBeenCalled()
    expect(onNextPlayer).not.toHaveBeenCalled()
  })

  it('keeps the game running when lighting the hit segment fails', async () => {
    const granboard = fakeGranboard()
    granboard.highlight.mockImplementationOnce(async () => {
      throw new Error('GATT write failed')
    })
    const { api, onHit } = setup({ granboard })
    await api.connect()
    const unhandled = await collectUnhandled(() => granboard.l.hit!(granHit('triple', 20, 3, 60)))
    expect(onHit).toHaveBeenCalledWith(expect.objectContaining({ label: 'T20' }))
    expect(api.status.value).toBe('connected')
    expect(unhandled).toEqual([])
  })
})

describe('useBoard: Canaveral events', () => {
  it('forwards darts and the next-player button', async () => {
    const { api, onHit, onNextPlayer, sdb } = setup({ device: ED900 })
    await api.connect()
    sdb.l.event!({ kind: 'dart', hit: t20 })
    sdb.l.event!({ kind: 'next-player' })
    expect(onHit).toHaveBeenCalledWith(t20)
    expect(onNextPlayer).toHaveBeenCalledTimes(1)
  })

  it('ignores repeated and invalid frames', async () => {
    const { api, onHit, onNextPlayer, sdb } = setup({ device: ED900 })
    await api.connect()
    sdb.l.event!({ kind: 'ignored' })
    sdb.l.event!({ kind: 'invalid' })
    expect(onHit).not.toHaveBeenCalled()
    expect(onNextPlayer).not.toHaveBeenCalled()
  })
})

describe('useBoard: errors', () => {
  it('shows the message when the user cancels the pairing dialog', async () => {
    const { api, deps } = setup()
    deps.pick = vi.fn(async () => {
      throw new DOMException('User cancelled the requestDevice() chooser.', 'NotFoundError')
    })
    await api.connect()
    expect(api.status.value).toBe('error')
    expect(api.error.value).toBe('User cancelled the requestDevice() chooser.')
    expect(api.boardName.value).toBeNull()
  })

  it('does not open any board when nothing was picked', async () => {
    const { api, deps } = setup()
    deps.pick = vi.fn(async () => {
      throw new Error('cancelled')
    })
    await api.connect()
    expect(deps.openGranboard).not.toHaveBeenCalled()
    expect(deps.openSdb).not.toHaveBeenCalled()
  })

  it.each([
    ['Granboard', GRANBOARD, 'openGranboard'],
    ['Canaveral', ED900, 'openSdb'],
  ] as const)('reports a %s that cannot be opened', async (_name, device, open) => {
    const { api, deps } = setup({ device })
    deps[open] = vi.fn(async () => {
      throw new Error('No Services matching UUID')
    })
    await api.connect()
    expect(api.status.value).toBe('error')
    expect(api.error.value).toBe('No Services matching UUID')
    expect(api.boardName.value).toBeNull()
  })

  it('reports non-Error failures as text', async () => {
    const { api, deps } = setup()
    deps.pick = vi.fn(() => Promise.reject('nope'))
    await api.connect()
    expect(api.error.value).toBe('nope')
  })

  it('clears an earlier error when a retry succeeds', async () => {
    const { api, deps } = setup()
    const good = deps.pick
    deps.pick = vi.fn().mockRejectedValueOnce(new Error('timeout')).mockImplementation(good)
    await api.connect()
    expect(api.status.value).toBe('error')
    await api.connect()
    expect(api.status.value).toBe('connected')
    expect(api.error.value).toBeNull()
  })
})

describe.each([
  ['Granboard', GRANBOARD],
  ['Canaveral', ED900],
] as const)('useBoard: %s connection lifetime', (_name, device) => {
  const drop = (s: ReturnType<typeof setup>) => (device === GRANBOARD ? s.granboard.l.disconnect!() : s.sdb.l.disconnect!())
  const closeFn = (s: ReturnType<typeof setup>) => (device === GRANBOARD ? s.granboard.close : s.sdb.close)

  it('marks the board disconnected when it drops, and can reconnect', async () => {
    const s = setup({ device })
    await s.api.connect()
    drop(s)
    expect(s.api.status.value).toBe('disconnected')
    expect(s.api.boardName.value).toBeNull()
    await s.api.connect()
    expect(s.api.status.value).toBe('connected')
    expect(s.api.boardName.value).not.toBeNull()
  })

  it('disconnects on request and unsubscribes', async () => {
    const s = setup({ device })
    await s.api.connect()
    await s.api.disconnect()
    expect(closeFn(s)).toHaveBeenCalled()
    expect(s.api.status.value).toBe('disconnected')
    expect(s.api.boardName.value).toBeNull()
  })

  it('still ends up disconnected when closing the connection fails', async () => {
    const s = setup({ device })
    closeFn(s).mockImplementationOnce(async () => {
      throw new Error('already gone')
    })
    await s.api.connect()
    await expect(s.api.disconnect()).resolves.toBeUndefined()
    expect(s.api.status.value).toBe('disconnected')
  })

  it('disconnects on unmount without unhandled rejections, even if closing fails', async () => {
    const s = setup({ device })
    closeFn(s).mockImplementationOnce(async () => {
      throw new Error('already gone')
    })
    await s.api.connect()
    const unhandled = await collectUnhandled(() => s.w.unmount())
    expect(closeFn(s)).toHaveBeenCalled()
    expect(unhandled).toEqual([])
  })
})

describe('useBoard: disconnect without a board', () => {
  it('can disconnect without ever connecting', async () => {
    const { api } = setup()
    await api.disconnect()
    expect(api.status.value).toBe('disconnected')
  })
})
