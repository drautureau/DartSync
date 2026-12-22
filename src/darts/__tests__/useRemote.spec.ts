// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { useRemote, type RemoteDeps } from '../useRemote'
import type { RemoteClient } from '../remoteConnection'
import type { BoardMessage } from '../remote'

const hit = { ring: 'treble', sector: 20, multiplier: 3, score: 60, label: 'T20' } as const

function fakeClient() {
  const l = { message: null as null | ((m: BoardMessage) => void), disconnect: null as null | (() => void) }
  const off = { message: vi.fn(), disconnect: vi.fn() }
  const client = {
    send: vi.fn(),
    onMessage: (cb: (m: BoardMessage) => void) => ((l.message = cb), off.message),
    onDisconnect: (cb: () => void) => ((l.disconnect = cb), off.disconnect),
    close: vi.fn(),
  }
  return { client: client as RemoteClient & typeof client, l, off }
}

function setup(client = fakeClient()) {
  const deps: RemoteDeps = { open: vi.fn(async () => client.client), newCode: () => 'HOSTCODE' }
  const onHit = vi.fn()
  const onNextPlayer = vi.fn()
  let api!: ReturnType<typeof useRemote>
  const w = mount(
    defineComponent({
      setup() {
        api = useRemote({ onHit, onNextPlayer }, deps)
        return () => null
      },
    }),
  )
  return { api, w, deps, c: client, onHit, onNextPlayer }
}

describe('useRemote as host', () => {
  it('opens a new room as host and shows its code', async () => {
    const { api, deps } = setup()
    await api.host('ws://relay')
    expect(deps.open).toHaveBeenCalledWith({ server: 'ws://relay', room: 'HOSTCODE', role: 'host' })
    expect(api.status.value).toBe('connected')
    expect(api.role.value).toBe('host')
    expect(api.room.value).toBe('HOSTCODE')
  })

  it('passes on what the board reports, and does not play what comes back', async () => {
    const { api, c, onHit } = setup()
    await api.host('ws://relay')
    api.send({ kind: 'dart', hit })
    expect(c.client.send).toHaveBeenCalledWith({ kind: 'dart', hit })
    expect(c.l.message).toBeNull()
    expect(onHit).not.toHaveBeenCalled()
  })

  it('sends nothing while not sharing', () => {
    const { api, c } = setup()
    api.send({ kind: 'next-player' })
    expect(c.client.send).not.toHaveBeenCalled()
  })
})

describe('useRemote as guest', () => {
  it('joins the room the user typed, normalized', async () => {
    const { api, deps } = setup()
    await api.join('ws://relay', ' abcd efgh ')
    expect(deps.open).toHaveBeenCalledWith({ server: 'ws://relay', room: 'ABCDEFGH', role: 'guest' })
    expect(api.status.value).toBe('connected')
    expect(api.room.value).toBe('ABCDEFGH')
  })

  it('refuses a malformed code without contacting the relay', async () => {
    const { api, deps } = setup()
    await api.join('ws://relay', 'abc')
    expect(deps.open).not.toHaveBeenCalled()
    expect(api.status.value).toBe('error')
    expect(api.error.value).toContain('8-character')
  })

  it('plays darts and next-player from the host', async () => {
    const { api, c, onHit, onNextPlayer } = setup()
    await api.join('ws://relay', 'ABCDEFGH')
    c.l.message!({ kind: 'dart', hit })
    c.l.message!({ kind: 'next-player' })
    expect(onHit).toHaveBeenCalledWith(hit)
    expect(onNextPlayer).toHaveBeenCalledTimes(1)
  })

  it('never sends anything back', async () => {
    const { api, c } = setup()
    await api.join('ws://relay', 'ABCDEFGH')
    api.send({ kind: 'next-player' })
    expect(c.client.send).not.toHaveBeenCalled()
  })
})

describe('useRemote connection lifetime', () => {
  it('shows why the relay failed, and clears the error on a retry', async () => {
    const { api, deps } = setup()
    deps.open = vi.fn().mockRejectedValueOnce(new Error('room already has a board')).mockImplementation(async () => fakeClient().client)
    await api.host('ws://relay')
    expect(api.status.value).toBe('error')
    expect(api.error.value).toBe('room already has a board')
    expect(api.room.value).toBeNull()
    await api.host('ws://relay')
    expect(api.status.value).toBe('connected')
    expect(api.error.value).toBeNull()
  })

  it('marks itself disconnected when the relay drops, forgetting the room', async () => {
    const { api, c } = setup()
    await api.host('ws://relay')
    c.l.disconnect!()
    expect(api.status.value).toBe('disconnected')
    expect(api.room.value).toBeNull()
    expect(api.role.value).toBeNull()
    api.send({ kind: 'next-player' })
    expect(c.client.send).not.toHaveBeenCalled()
  })

  it('closes on request and unsubscribes', async () => {
    const { api, c } = setup()
    await api.join('ws://relay', 'ABCDEFGH')
    await api.disconnect()
    expect(c.client.close).toHaveBeenCalled()
    expect(c.off.message).toHaveBeenCalled()
    expect(api.status.value).toBe('disconnected')
  })

  it('joining again closes the previous connection first', async () => {
    const { api, c } = setup()
    await api.join('ws://relay', 'ABCDEFGH')
    await api.join('ws://relay', 'BCDEFGHJ')
    expect(c.client.close).toHaveBeenCalledTimes(1)
  })

  it('survives a failing close, also on unmount', async () => {
    const { api, c, w } = setup()
    c.client.close.mockImplementation(() => {
      throw new Error('gone')
    })
    await api.host('ws://relay')
    await expect(api.disconnect()).resolves.toBeUndefined()
    await api.host('ws://relay')
    w.unmount()
    await flushPromises()
    expect(c.client.close).toHaveBeenCalledTimes(2)
  })

  it('can disconnect without ever connecting, and stays idle', async () => {
    const { api } = setup()
    await api.disconnect()
    expect(api.status.value).toBe('idle')
  })

  it('uses the browser WebSocket and a random room code by default', async () => {
    const urls: string[] = []
    vi.stubGlobal('WebSocket', function (url: string) {
      urls.push(url)
      return { readyState: 0, close() {}, send() {} }
    })
    let api!: ReturnType<typeof useRemote>
    mount(defineComponent({ setup() { api = useRemote({ onHit: vi.fn(), onNextPlayer: vi.fn() }); return () => null } }))
    void api.host('ws://relay')
    await flushPromises()
    vi.unstubAllGlobals()
    expect(api.status.value).toBe('connecting')
    const url = new URL(urls[0]!)
    expect(url.searchParams.get('role')).toBe('host')
    expect(url.searchParams.get('room')).toMatch(/^[A-Z2-9]{8}$/)
  })
})
