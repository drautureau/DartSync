// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'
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
    highlightHit: m.highlightHit,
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
