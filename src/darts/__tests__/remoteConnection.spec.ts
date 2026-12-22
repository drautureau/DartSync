import { describe, expect, it, vi } from 'vitest'
import { connectRemote, type SocketLike } from '../remoteConnection'

const hit = { ring: 'treble', sector: 20, multiplier: 3, score: 60, label: 'T20' } as const

function fakeSocket() {
  const socket: SocketLike & { sent: string[]; closed: boolean } = {
    readyState: 0,
    sent: [],
    closed: false,
    send(d) {
      this.sent.push(d)
    },
    close() {
      this.closed = true
    },
    onopen: null,
    onmessage: null,
    onclose: null,
    onerror: null,
  }
  return socket
}
const open = (s: SocketLike) => {
  s.readyState = 1
  s.onopen!()
}
const options = { server: 'ws://relay.test', room: 'ABCDEFGH', role: 'host' } as const

describe('connectRemote', () => {
  it('connects to the relay address and resolves once open', async () => {
    const s = fakeSocket()
    const factory = vi.fn(() => s)
    const pending = connectRemote(options, factory)
    expect(factory).toHaveBeenCalledWith('ws://relay.test/?room=ABCDEFGH&role=host')
    open(s)
    await expect(pending).resolves.toBeDefined()
  })

  it('rejects with the relay reason when turned away before opening', async () => {
    const s = fakeSocket()
    const pending = connectRemote(options, () => s)
    s.onerror!()
    s.onclose!({ code: 4009, reason: 'room already has a board' })
    await expect(pending).rejects.toThrow('room already has a board')
  })

  it('rejects with a default message when there is no reason', async () => {
    const s = fakeSocket()
    const pending = connectRemote(options, () => s)
    s.onclose!({ code: 1006, reason: '' })
    await expect(pending).rejects.toThrow('Could not reach the relay server.')
  })

  it('sends messages once open, and not before or after closing', async () => {
    const s = fakeSocket()
    const pending = connectRemote(options, () => s)
    open(s)
    const client = await pending
    client.send({ kind: 'next-player' })
    s.readyState = 3
    client.send({ kind: 'next-player' })
    expect(s.sent).toEqual(['{"kind":"next-player"}'])
  })

  it('delivers valid messages and drops everything else', async () => {
    const s = fakeSocket()
    const pending = connectRemote({ ...options, role: 'guest' }, () => s)
    open(s)
    const client = await pending
    const got = vi.fn()
    const off = client.onMessage(got)
    s.onmessage!({ data: JSON.stringify({ kind: 'dart', hit }) })
    s.onmessage!({ data: 'garbage' })
    s.onmessage!({ data: new ArrayBuffer(4) })
    expect(got).toHaveBeenCalledTimes(1)
    expect(got).toHaveBeenCalledWith({ kind: 'dart', hit })
    off()
    s.onmessage!({ data: '{"kind":"next-player"}' })
    expect(got).toHaveBeenCalledTimes(1)
  })

  it('tells listeners when the connection drops, and closes on request', async () => {
    const s = fakeSocket()
    const pending = connectRemote(options, () => s)
    open(s)
    const client = await pending
    const dropped = vi.fn()
    const off = client.onDisconnect(dropped)
    s.onclose!({ code: 1006, reason: '' })
    expect(dropped).toHaveBeenCalledTimes(1)
    off()
    s.onclose!({ code: 1006, reason: '' })
    expect(dropped).toHaveBeenCalledTimes(1)
    client.close()
    expect(s.closed).toBe(true)
  })

  it('uses the browser WebSocket by default', async () => {
    const created: string[] = []
    vi.stubGlobal('WebSocket', function (this: unknown, url: string) {
      created.push(url)
      return fakeSocket()
    })
    void connectRemote(options)
    vi.unstubAllGlobals()
    expect(created).toEqual(['ws://relay.test/?room=ABCDEFGH&role=host'])
  })
})
