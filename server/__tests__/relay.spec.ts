import { afterEach, describe, expect, it } from 'vitest'
import { WebSocket } from 'ws'
import { CLOSE, startRelay } from '../relay.ts'

const T20 = JSON.stringify({ kind: 'dart', hit: { ring: 'treble', sector: 20, multiplier: 3, score: 60, label: 'T20' } })
const ROOM = 'ABCDEFGH'

let closers: (() => Promise<void>)[] = []
afterEach(async () => {
  await Promise.all(closers.map((c) => c()))
  closers = []
})

async function relay(allowedOrigins?: string[]) {
  const r = await startRelay({ port: 0, allowedOrigins })
  closers.push(r.close)
  const address = r.server.address()
  return `ws://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
}

/** Connect and wait until open (resolves) or closed by the relay (resolves with the close code). */
function connect(base: string, query: string, headers?: Record<string, string>) {
  const ws = new WebSocket(`${base}/?${query}`, { headers })
  const messages: string[] = []
  ws.on('message', (d) => messages.push(d.toString()))
  closers.push(async () => ws.terminate())
  const closed = new Promise<{ code: number; reason: string }>((r) => ws.on('close', (code, reason) => r({ code, reason: reason.toString() })))
  const opened = new Promise<boolean>((r) => {
    ws.on('open', () => r(true))
    ws.on('close', () => r(false))
    ws.on('error', () => {})
  })
  return { ws, messages, opened, closed }
}
const until = async (cond: () => boolean) => {
  for (let i = 0; i < 200 && !cond(); i++) await new Promise((r) => setTimeout(r, 10))
}
const pause = () => new Promise((r) => setTimeout(r, 100))

describe('relay', () => {
  it('forwards what the host sends to every guest in the room', async () => {
    const base = await relay()
    const host = connect(base, `room=${ROOM}&role=host`)
    const g1 = connect(base, `room=${ROOM}&role=guest`)
    const g2 = connect(base, `room=${ROOM}&role=guest`)
    await Promise.all([host.opened, g1.opened, g2.opened])
    host.ws.send(T20)
    await until(() => g1.messages.length > 0 && g2.messages.length > 0)
    expect(g1.messages).toEqual([T20])
    expect(g2.messages).toEqual([T20])
  })

  it('keeps rooms apart', async () => {
    const base = await relay()
    const host = connect(base, `room=${ROOM}&role=host`)
    const other = connect(base, 'room=BCDEFGHJ&role=guest')
    await Promise.all([host.opened, other.opened])
    host.ws.send(T20)
    await pause()
    expect(other.messages).toEqual([])
  })

  it('does not relay what a guest sends', async () => {
    const base = await relay()
    const host = connect(base, `room=${ROOM}&role=host`)
    const guest = connect(base, `room=${ROOM}&role=guest`)
    await Promise.all([host.opened, guest.opened])
    guest.ws.send(T20)
    await pause()
    expect(host.messages).toEqual([])
  })

  it('drops messages that are not board messages, or binary', async () => {
    const base = await relay()
    const host = connect(base, `room=${ROOM}&role=host`)
    const guest = connect(base, `room=${ROOM}&role=guest`)
    await Promise.all([host.opened, guest.opened])
    host.ws.send('{"kind":"evil"}')
    host.ws.send(Buffer.from(T20), { binary: true })
    host.ws.send('{"kind":"next-player"}')
    await until(() => guest.messages.length > 0)
    await pause()
    expect(guest.messages).toEqual(['{"kind":"next-player"}'])
  })

  it('closes a connection that sends an oversized message', async () => {
    const base = await relay()
    const host = connect(base, `room=${ROOM}&role=host`)
    await host.opened
    host.ws.send('x'.repeat(5000))
    expect((await host.closed).code).toBe(1009)
  })

  it.each([
    ['a missing room', 'role=host'],
    ['a malformed room', 'room=abc&role=host'],
    ['a missing role', `room=${ROOM}`],
    ['an unknown role', `room=${ROOM}&role=admin`],
  ])('turns away %s', async (_n, query) => {
    const c = connect(await relay(), query)
    expect((await c.closed).code).toBe(CLOSE.badRequest)
  })

  it('allows one host per room, and frees the room when the host leaves', async () => {
    const base = await relay()
    const first = connect(base, `room=${ROOM}&role=host`)
    await first.opened
    const second = connect(base, `room=${ROOM}&role=host`)
    expect((await second.closed).code).toBe(CLOSE.hostTaken)
    first.ws.close()
    await first.closed
    const third = connect(base, `room=${ROOM}&role=host`)
    expect(await third.opened).toBe(true)
  })

  it('limits the guests per room', async () => {
    const base = await relay()
    const guests = Array.from({ length: 8 }, () => connect(base, `room=${ROOM}&role=guest`))
    await Promise.all(guests.map((g) => g.opened))
    const extra = connect(base, `room=${ROOM}&role=guest`)
    expect((await extra.closed).code).toBe(CLOSE.roomFull)
  })

  it('keeps guests in the room when the host leaves, for a new host', async () => {
    const base = await relay()
    const host = connect(base, `room=${ROOM}&role=host`)
    const guest = connect(base, `room=${ROOM}&role=guest`)
    await Promise.all([host.opened, guest.opened])
    host.ws.close()
    await host.closed
    const again = connect(base, `room=${ROOM}&role=host`)
    await again.opened
    again.ws.send(T20)
    await until(() => guest.messages.length > 0)
    expect(guest.messages).toEqual([T20])
  })

  it('does not send to a guest that has left', async () => {
    const base = await relay()
    const host = connect(base, `room=${ROOM}&role=host`)
    const guest = connect(base, `room=${ROOM}&role=guest`)
    await Promise.all([host.opened, guest.opened])
    guest.ws.close()
    await guest.closed
    host.ws.send(T20)
    await pause()
    expect(guest.messages).toEqual([])
  })

  it('only accepts the allowed browser origins when some are configured', async () => {
    const base = await relay(['https://good.example'])
    const bad = connect(base, `room=${ROOM}&role=guest`, { Origin: 'https://evil.example' })
    expect((await bad.closed).code).toBe(CLOSE.forbidden)
    const none = connect(base, `room=${ROOM}&role=guest`)
    expect((await none.closed).code).toBe(CLOSE.forbidden)
    const good = connect(base, `room=${ROOM}&role=guest`, { Origin: 'https://good.example' })
    expect(await good.opened).toBe(true)
  })

  it('answers plain HTTP with 426', async () => {
    const base = await relay()
    const res = await fetch(base.replace('ws:', 'http:'))
    expect(res.status).toBe(426)
  })
})
