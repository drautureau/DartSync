import { createServer, type Server } from 'node:http'
import { WebSocketServer, type WebSocket } from 'ws'
import { isRoomCode, MAX_MESSAGE_BYTES, parseMessage } from '../src/darts/remote.ts'

/** Close codes the client shows as reasons. */
export const CLOSE = { badRequest: 4000, hostTaken: 4009, roomFull: 4013, forbidden: 4003 } as const

const MAX_GUESTS_PER_ROOM = 8

interface Room {
  host: WebSocket | null
  guests: Set<WebSocket>
}

export interface RelayOptions {
  port: number
  /** Browser origins allowed to connect (e.g. https://drautureau.github.io). Empty: any. */
  allowedOrigins?: string[]
}

/**
 * Relays what the board host sends to every guest in the same room. Guests cannot send.
 * Only well-formed board messages are relayed; nothing is stored.
 */
export function startRelay({ port, allowedOrigins = [] }: RelayOptions): Promise<{ server: Server; close(): Promise<void> }> {
  const rooms = new Map<string, Room>()
  const http = createServer((_req, res) => res.writeHead(426).end('Upgrade Required'))
  const wss = new WebSocketServer({ server: http, maxPayload: MAX_MESSAGE_BYTES })

  wss.on('connection', (socket, request) => {
    socket.on('error', () => {}) // e.g. an oversized message: ws closes the socket itself
    const origin = request.headers.origin
    if (allowedOrigins.length > 0 && (!origin || !allowedOrigins.includes(origin))) return socket.close(CLOSE.forbidden, 'origin not allowed')
    const params = new URL(request.url ?? '/', 'http://relay').searchParams
    const room = params.get('room') ?? ''
    const role = params.get('role')
    if (!isRoomCode(room) || (role !== 'host' && role !== 'guest')) return socket.close(CLOSE.badRequest, 'bad room or role')
    const entry = rooms.get(room) ?? { host: null, guests: new Set<WebSocket>() }
    if (role === 'host' && entry.host) return socket.close(CLOSE.hostTaken, 'room already has a board')
    if (role === 'guest' && entry.guests.size >= MAX_GUESTS_PER_ROOM) return socket.close(CLOSE.roomFull, 'room is full')
    rooms.set(room, entry)
    if (role === 'host') entry.host = socket
    else entry.guests.add(socket)

    socket.on('message', (data, isBinary) => {
      if (role !== 'host' || isBinary) return
      const text = data.toString()
      if (!parseMessage(text)) return
      for (const guest of entry.guests) if (guest.readyState === guest.OPEN) guest.send(text)
    })
    socket.on('close', () => {
      if (entry.host === socket) entry.host = null
      entry.guests.delete(socket)
      if (!entry.host && entry.guests.size === 0) rooms.delete(room)
    })
  })

  return new Promise((resolve) =>
    http.listen(port, () =>
      resolve({
        server: http,
        close: () =>
          new Promise<void>((done) => {
            wss.clients.forEach((c) => c.terminate())
            wss.close(() => http.close(() => done()))
          }),
      }),
    ),
  )
}
