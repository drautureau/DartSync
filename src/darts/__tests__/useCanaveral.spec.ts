// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { useCanaveral } from '../useCanaveral'
import type { SdbClient } from '../sdbConnection'
import type { SdbEvent } from '../sdb'
import type { DartHit } from '../geometry'

const t20: DartHit = { ring: 'treble', sector: 20, multiplier: 3, score: 60, label: 'T20' }

function fakeClient() {
  const listeners = { event: null as null | ((e: SdbEvent) => void), disconnect: null as null | (() => void) }
  const off = { event: vi.fn(), disconnect: vi.fn() }
  const client: SdbClient = {
    deviceName: 'SDB-BT',
    onEvent: (cb) => ((listeners.event = cb), off.event),
    onDisconnect: (cb) => ((listeners.disconnect = cb), off.disconnect),
    disconnect: vi.fn(async () => {}),
  }
  return { client, listeners, off }
}

function setup(open: () => Promise<SdbClient>) {
  const onHit = vi.fn()
  const onNextPlayer = vi.fn()
  let api!: ReturnType<typeof useCanaveral>
  const w = mount(
    defineComponent({
      setup() {
        api = useCanaveral({ onHit, onNextPlayer }, open)
        return () => null
      },
    }),
  )
  return { api, w, onHit, onNextPlayer }
}

beforeEach(() => {
  Object.defineProperty(navigator, 'bluetooth', { value: {}, configurable: true })
})
afterEach(() => {
  Reflect.deleteProperty(navigator, 'bluetooth')
})

describe('useCanaveral', () => {
  it('reports whether Web Bluetooth is supported and starts idle', () => {
    const f = fakeClient()
    expect(setup(async () => f.client).api.supported).toBe(true)
    expect(setup(async () => f.client).api.status.value).toBe('idle')
    Reflect.deleteProperty(navigator, 'bluetooth')
    expect(setup(async () => f.client).api.supported).toBe(false)
  })

  it('connects and forwards darts and the next-player button', async () => {
    const f = fakeClient()
    const { api, onHit, onNextPlayer } = setup(async () => f.client)
    await api.connect()
    expect(api.status.value).toBe('connected')
    f.listeners.event!({ kind: 'dart', hit: t20 })
    f.listeners.event!({ kind: 'next-player' })
    expect(onHit).toHaveBeenCalledWith(t20)
    expect(onNextPlayer).toHaveBeenCalledTimes(1)
  })

  it('ignores repeated, ignored and invalid frames', async () => {
    const f = fakeClient()
    const { api, onHit, onNextPlayer } = setup(async () => f.client)
    await api.connect()
    f.listeners.event!({ kind: 'ignored' })
    f.listeners.event!({ kind: 'invalid' })
    expect(onHit).not.toHaveBeenCalled()
    expect(onNextPlayer).not.toHaveBeenCalled()
  })

  it('is "connecting" while the connection is pending', async () => {
    const f = fakeClient()
    let resolve!: (c: SdbClient) => void
    const { api } = setup(() => new Promise((r) => (resolve = r)))
    const pending = api.connect()
    expect(api.status.value).toBe('connecting')
    resolve(f.client)
    await pending
    expect(api.status.value).toBe('connected')
  })

  it('shows the message when the user cancels the pairing dialog', async () => {
    const { api } = setup(async () => {
      throw new DOMException('User cancelled the requestDevice() chooser.', 'NotFoundError')
    })
    await api.connect()
    expect(api.status.value).toBe('error')
    expect(api.error.value).toBe('User cancelled the requestDevice() chooser.')
  })

  it('reports non-Error failures as text', async () => {
    const { api } = setup(() => Promise.reject('nope'))
    await api.connect()
    expect(api.error.value).toBe('nope')
  })

  it('clears an earlier error when a retry succeeds', async () => {
    const f = fakeClient()
    const open = vi.fn().mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce(f.client)
    const { api } = setup(open)
    await api.connect()
    expect(api.status.value).toBe('error')
    await api.connect()
    expect(api.status.value).toBe('connected')
    expect(api.error.value).toBeNull()
  })

  it('marks the board disconnected when it drops, and can reconnect with fresh listeners', async () => {
    const first = fakeClient()
    const second = fakeClient()
    const open = vi.fn().mockResolvedValueOnce(first.client).mockResolvedValueOnce(second.client)
    const { api, onHit } = setup(open)
    await api.connect()
    first.listeners.disconnect!()
    expect(api.status.value).toBe('disconnected')
    expect(first.off.event).toHaveBeenCalled()
    await api.connect()
    second.listeners.event!({ kind: 'dart', hit: t20 })
    expect(api.status.value).toBe('connected')
    expect(onHit).toHaveBeenCalledTimes(1)
  })

  it('disconnects on request and unsubscribes', async () => {
    const f = fakeClient()
    const { api } = setup(async () => f.client)
    await api.connect()
    await api.disconnect()
    expect(f.client.disconnect).toHaveBeenCalled()
    expect(f.off.event).toHaveBeenCalled()
    expect(f.off.disconnect).toHaveBeenCalled()
    expect(api.status.value).toBe('disconnected')
  })

  it('still ends up disconnected when closing the connection fails', async () => {
    const f = fakeClient()
    f.client.disconnect = async () => {
      throw new Error('already gone')
    }
    const { api } = setup(async () => f.client)
    await api.connect()
    await expect(api.disconnect()).resolves.toBeUndefined()
    expect(api.status.value).toBe('disconnected')
  })

  it('disconnects when the component unmounts, without unhandled rejections', async () => {
    const f = fakeClient()
    f.client.disconnect = async () => {
      throw new Error('already gone')
    }
    const seen: unknown[] = []
    const onRejection = (e: unknown) => void seen.push(e)
    process.on('unhandledRejection', onRejection)
    const { api, w } = setup(async () => f.client)
    await api.connect()
    w.unmount()
    await flushPromises()
    await new Promise((r) => setTimeout(r, 0))
    process.off('unhandledRejection', onRejection)
    expect(seen).toEqual([])
  })

  it('can disconnect without ever connecting', async () => {
    const { api } = setup(async () => fakeClient().client)
    await api.disconnect()
    expect(api.status.value).toBe('disconnected')
  })
})
