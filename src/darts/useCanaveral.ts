import { onBeforeUnmount, ref } from 'vue'
import type { DartHit } from './geometry'
import { bestEffort, hasWebBluetooth, messageOf, type BoardStatus } from './boardConnection'
import { connectSdb, type SdbClient } from './sdbConnection'

export interface CanaveralHandlers {
  onHit: (hit: DartHit) => void
  /** The board's red "next player" button was pressed. */
  onNextPlayer: () => void
}

/**
 * Connect to a Canaveral ED 900 (or another SDBplay board) over Web Bluetooth (Chrome/Edge/Opera).
 * `connect` must be called from a user gesture such as a click.
 */
export function useCanaveral({ onHit, onNextPlayer }: CanaveralHandlers, open: () => Promise<SdbClient> = connectSdb) {
  const status = ref<BoardStatus>('idle')
  const error = ref<string | null>(null)
  const supported = hasWebBluetooth()
  let client: SdbClient | null = null
  const unsubscribers: (() => void)[] = []

  function release() {
    unsubscribers.splice(0).forEach((off) => off())
  }

  async function connect() {
    status.value = 'connecting'
    error.value = null
    try {
      const opened = await open()
      client = opened
      unsubscribers.push(
        opened.onEvent((event) => {
          if (event.kind === 'dart') onHit(event.hit)
          else if (event.kind === 'next-player') onNextPlayer()
        }),
        opened.onDisconnect(() => {
          release()
          status.value = 'disconnected'
          client = null
        }),
      )
      status.value = 'connected'
    } catch (e) {
      error.value = messageOf(e)
      status.value = 'error'
    }
  }

  async function disconnect() {
    release()
    const closing = client
    client = null
    status.value = 'disconnected'
    await bestEffort(() => closing?.disconnect())
  }

  onBeforeUnmount(() => void disconnect())
  return { status, error, supported, connect, disconnect }
}
