import { encodeMessage, parseMessage, relayAddress, type BoardMessage, type RemoteRole } from './remote'

/** The part of the browser's WebSocket that is used, so tests can fake it. */
export interface SocketLike {
  readyState: number
  send(data: string): void
  close(): void
  onopen: (() => void) | null
  onmessage: ((e: { data: unknown }) => void) | null
  onclose: ((e: { code: number; reason: string }) => void) | null
  onerror: (() => void) | null
}
export type SocketFactory = (url: string) => SocketLike

const OPEN = 1

export interface RemoteClient {
  send(message: BoardMessage): void
  onMessage(cb: (message: BoardMessage) => void): () => void
  onDisconnect(cb: () => void): () => void
  close(): void
}

export interface RemoteOptions {
  server: string
  room: string
  role: RemoteRole
}

const defaultFactory: SocketFactory = (url) => new WebSocket(url) as unknown as SocketLike

/** Open a connection to the relay. Rejects when it cannot be opened or the relay turns the client away. */
export function connectRemote(
  { server, room, role }: RemoteOptions,
  createSocket: SocketFactory = defaultFactory,
): Promise<RemoteClient> {
  return new Promise((resolve, reject) => {
    const socket = createSocket(relayAddress(server, room, role))
    const messageListeners = new Set<(m: BoardMessage) => void>()
    const closeListeners = new Set<() => void>()
    let opened = false

    const client: RemoteClient = {
      send: (message) => {
        if (socket.readyState === OPEN) socket.send(encodeMessage(message))
      },
      onMessage: (cb) => (messageListeners.add(cb), () => void messageListeners.delete(cb)),
      onDisconnect: (cb) => (closeListeners.add(cb), () => void closeListeners.delete(cb)),
      close: () => socket.close(),
    }

    socket.onopen = () => {
      opened = true
      resolve(client)
    }
    socket.onmessage = ({ data }) => {
      const message = typeof data === 'string' ? parseMessage(data) : null
      if (message) messageListeners.forEach((cb) => cb(message))
    }
    socket.onerror = () => {} // the close event that follows carries what is useful
    socket.onclose = ({ reason }) => {
      if (opened) closeListeners.forEach((cb) => cb())
      else reject(new Error(reason || 'Could not reach the relay server.'))
    }
  })
}
