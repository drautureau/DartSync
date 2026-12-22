import { onBeforeUnmount, ref } from 'vue'
import { bestEffort, messageOf, type BoardStatus } from './boardConnection'
import { isRoomCode, newRoomCode, normalizeRoomCode, type BoardMessage, type RemoteRole } from './remote'
import { connectRemote, type RemoteClient, type RemoteOptions } from './remoteConnection'

export interface RemoteHandlers {
  onHit: (hit: Extract<BoardMessage, { kind: 'dart' }>['hit']) => void
  onNextPlayer: () => void
}

export interface RemoteDeps {
  open(options: RemoteOptions): Promise<RemoteClient>
  newCode(): string
}

const defaultDeps: RemoteDeps = { open: (options) => connectRemote(options), newCode: () => newRoomCode() }

/**
 * The relay side of a remote board. As the host (the device next to the board) it shares what the
 * board reports under a new room code; as a guest it plays what the host's board reports.
 */
export function useRemote({ onHit, onNextPlayer }: RemoteHandlers, deps: RemoteDeps = defaultDeps) {
  const status = ref<BoardStatus>('idle')
  const error = ref<string | null>(null)
  const role = ref<RemoteRole | null>(null)
  const room = ref<string | null>(null)
  let client: RemoteClient | null = null
  const unsubscribers: (() => void)[] = []

  const release = () => unsubscribers.splice(0).forEach((off) => off())

  function dropped() {
    release()
    client = null
    role.value = null
    room.value = null
    status.value = 'disconnected'
  }

  async function open(as: RemoteRole, server: string, code: string) {
    await disconnect()
    status.value = 'connecting'
    error.value = null
    try {
      const opened = await deps.open({ server, room: code, role: as })
      client = opened
      role.value = as
      room.value = code
      unsubscribers.push(opened.onDisconnect(dropped))
      if (as === 'guest') {
        unsubscribers.push(
          opened.onMessage((m) => (m.kind === 'dart' ? onHit(m.hit) : onNextPlayer())),
        )
      }
      status.value = 'connected'
    } catch (e) {
      error.value = messageOf(e)
      status.value = 'error'
    }
  }

  /** Start sharing the board under a new room code. */
  const host = (server: string) => open('host', server, deps.newCode())

  /** Play the board of whoever shares `code`. */
  async function join(server: string, code: string) {
    const normalized = normalizeRoomCode(code)
    if (!isRoomCode(normalized)) {
      error.value = 'Enter the 8-character room code shown next to the board.'
      status.value = 'error'
      return
    }
    await open('guest', server, normalized)
  }

  /** Pass on what the local board reported (does nothing unless this device shares its board). */
  const send = (message: BoardMessage) => {
    if (role.value === 'host') client?.send(message)
  }

  async function disconnect() {
    release()
    const closing = client
    client = null
    role.value = null
    room.value = null
    if (closing) status.value = 'disconnected'
    await bestEffort(() => closing?.close())
  }

  onBeforeUnmount(() => void disconnect())

  return { status, error, role, room, host, join, send, disconnect }
}
