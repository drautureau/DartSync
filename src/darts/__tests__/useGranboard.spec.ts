// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { useGranboard } from '../useGranboard'

const m = vi.hoisted(() => ({
  hitCb: null as null | ((h: unknown) => void),
  disconnectCb: null as null | (() => void),
  offHit: vi.fn(),
  offDisconnect: vi.fn(),
  highlightHit: vi.fn(),
  disconnect: vi.fn(async () => {}),
  connect: vi.fn(),
}))

vi.mock('granboard', () => ({ connectWebBluetooth: m.connect }))

const hit = (ring: string, number: number | null, multiplier: number, score: number) => ({
  id: 'X', ring, number, multiplier, score, code: '', raw: new Uint8Array(),
})

function setup(onHit = vi.fn()) {
  let api!: ReturnType<typeof useGranboard>
  const w = mount(
    defineComponent({
      setup() {
        api = useGranboard(onHit)
        return () => null
      },
    }),
  )
  return { api, w, onHit }
}

beforeEach(() => {
  m.hitCb = null
  m.disconnectCb = null
  vi.clearAllMocks()
  m.connect.mockImplementation(async () => ({
    onHit: (cb: (h: unknown) => void) => ((m.hitCb = cb), m.offHit),
    onDisconnect: (cb: () => void) => ((m.disconnectCb = cb), m.offDisconnect),
    // a real async wrapper: Vitest handles the promises of mocks itself, which would hide unhandled rejections
    highlightHit: async (h: unknown) => {
      await m.highlightHit(h)
    },
    disconnect: m.disconnect,
  }))
  Object.defineProperty(navigator, 'bluetooth', { value: {}, configurable: true })
})

afterEach(() => {
  Reflect.deleteProperty(navigator, 'bluetooth')
})

describe('useGranboard', () => {
  it('reports whether Web Bluetooth is supported', () => {
    expect(setup().api.supported).toBe(true)
    Reflect.deleteProperty(navigator, 'bluetooth')
    expect(setup().api.supported).toBe(false)
  })

  it('starts idle', () => {
    expect(setup().api.status.value).toBe('idle')
  })

  it('connects and forwards hits as DartHits, lighting the segment', async () => {
    const { api, onHit } = setup()
    await api.connect()
    expect(api.status.value).toBe('connected')
    m.hitCb!(hit('triple', 20, 3, 60))
    expect(onHit).toHaveBeenCalledWith(expect.objectContaining({ label: 'T20', score: 60 }))
    expect(m.highlightHit).toHaveBeenCalledTimes(1)
  })

  it('does not forward the reset button but still lights nothing harmful', async () => {
    const { api, onHit } = setup()
    await api.connect()
    m.hitCb!(hit('button', null, 0, 0))
    expect(onHit).not.toHaveBeenCalled()
  })

  it('reports a connection error', async () => {
    m.connect.mockRejectedValueOnce(new Error('User cancelled'))
    const { api } = setup()
    await api.connect()
    expect(api.status.value).toBe('error')
    expect(api.error.value).toBe('User cancelled')
  })

  it('stringifies non-Error failures', async () => {
    m.connect.mockRejectedValueOnce('nope')
    const { api } = setup()
    await api.connect()
    expect(api.error.value).toBe('nope')
  })

  it('clears a previous error on a new attempt', async () => {
    m.connect.mockRejectedValueOnce(new Error('boom'))
    const { api } = setup()
    await api.connect()
    await api.connect()
    expect(api.error.value).toBeNull()
    expect(api.status.value).toBe('connected')
  })

  it('marks the status disconnected when the board drops', async () => {
    const { api } = setup()
    await api.connect()
    m.disconnectCb!()
    expect(api.status.value).toBe('disconnected')
  })

  it('disconnects on request and unsubscribes', async () => {
    const { api } = setup()
    await api.connect()
    await api.disconnect()
    expect(m.disconnect).toHaveBeenCalled()
    expect(m.offHit).toHaveBeenCalled()
    expect(m.offDisconnect).toHaveBeenCalled()
    expect(api.status.value).toBe('disconnected')
  })

  it('disconnects when the component unmounts', async () => {
    const { api, w } = setup()
    await api.connect()
    w.unmount()
    expect(m.disconnect).toHaveBeenCalled()
  })

  it('can disconnect without ever connecting', async () => {
    const { api } = setup()
    await api.disconnect()
    expect(api.status.value).toBe('disconnected')
  })
})

describe('useGranboard error handling', () => {
  /** Collect promise rejections nobody handled while `fn` runs. */
  async function collectUnhandled(fn: () => Promise<void>) {
    const seen: unknown[] = []
    const onRejection = (e: unknown) => void seen.push(e)
    process.on('unhandledRejection', onRejection)
    try {
      await fn()
      await flushPromises()
      await new Promise((r) => setTimeout(r, 0)) // let Node emit pending rejections
    } finally {
      process.off('unhandledRejection', onRejection)
    }
    return seen
  }

  it('shows the message when the user cancels the pairing dialog', async () => {
    m.connect.mockRejectedValueOnce(new DOMException('User cancelled the requestDevice() chooser.', 'NotFoundError'))
    const { api } = setup()
    await api.connect()
    expect(api.status.value).toBe('error')
    expect(api.error.value).toBe('User cancelled the requestDevice() chooser.')
  })

  it('does not subscribe to hits when the connection fails', async () => {
    m.connect.mockRejectedValueOnce(new Error('GATT unavailable'))
    const { api, onHit } = setup()
    await api.connect()
    expect(m.hitCb).toBeNull()
    expect(onHit).not.toHaveBeenCalled()
  })

  it('keeps the game running when lighting the hit segment fails', async () => {
    m.highlightHit.mockImplementationOnce(async () => {
      throw new Error('GATT write failed') // an async throw, so Node reports it if nobody handles it
    })
    const { api, onHit } = setup()
    await api.connect()
    const unhandled = await collectUnhandled(async () => m.hitCb!(hit('triple', 20, 3, 60)))
    expect(onHit).toHaveBeenCalledWith(expect.objectContaining({ label: 'T20' }))
    expect(api.status.value).toBe('connected')
    expect(unhandled).toEqual([])
  })

  it('still ends up disconnected when the Bluetooth disconnect call fails', async () => {
    m.disconnect.mockImplementationOnce(async () => {
      throw new Error('already gone')
    })
    const { api } = setup()
    await api.connect()
    await expect(api.disconnect()).resolves.toBeUndefined()
    expect(api.status.value).toBe('disconnected')
  })

  it('does not leave an unhandled rejection when disconnect fails on unmount', async () => {
    m.disconnect.mockImplementationOnce(async () => {
      throw new Error('already gone')
    })
    const { api, w } = setup()
    await api.connect()
    const unhandled = await collectUnhandled(async () => w.unmount())
    expect(unhandled).toEqual([])
  })

  it('can reconnect after the board drops, with fresh subscriptions', async () => {
    const { api, onHit } = setup()
    await api.connect()
    m.disconnectCb!()
    expect(api.status.value).toBe('disconnected')
    await api.connect()
    expect(api.status.value).toBe('connected')
    m.hitCb!(hit('double', 16, 2, 32))
    expect(onHit).toHaveBeenCalledWith(expect.objectContaining({ label: 'D16' }))
  })

  it('can connect successfully after a failed attempt', async () => {
    m.connect.mockRejectedValueOnce(new Error('timeout'))
    const { api, onHit } = setup()
    await api.connect()
    expect(api.status.value).toBe('error')
    await api.connect()
    expect(api.status.value).toBe('connected')
    expect(api.error.value).toBeNull()
    m.hitCb!(hit('inner', 5, 1, 5))
    expect(onHit).toHaveBeenCalledTimes(1)
  })

  it('reports "connecting" while the connection is pending', async () => {
    let resolve!: (v: unknown) => void
    m.connect.mockReturnValueOnce(new Promise((r) => (resolve = r)))
    const { api } = setup()
    const pending = api.connect()
    expect(api.status.value).toBe('connecting')
    resolve({
      onHit: () => () => {},
      onDisconnect: () => () => {},
      highlightHit: vi.fn(),
      disconnect: vi.fn(async () => {}),
    })
    await pending
    expect(api.status.value).toBe('connected')
  })
})
