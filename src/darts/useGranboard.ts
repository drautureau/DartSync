import { onBeforeUnmount, ref } from 'vue'
import { connectWebBluetooth, type GranboardClient } from 'granboard'
import type { DartHit } from './geometry'
import { toDartHit } from './granboardAdapter'
import { bestEffort, hasWebBluetooth, messageOf, type BoardStatus } from './boardConnection'

export type GranboardStatus = BoardStatus

/**
 * Connect to a Granboard over Web Bluetooth (Chrome/Edge/Opera).
 * `connect` must be called from a user gesture such as a click.
 */
export function useGranboard(onHit: (hit: DartHit) => void) {
  const status = ref<GranboardStatus>('idle')
  const error = ref<string | null>(null)
  const supported = hasWebBluetooth()
  let board: GranboardClient | null = null
  let offHit: (() => void) | null = null
  let offDisconnect: (() => void) | null = null

  async function connect() {
    status.value = 'connecting'
    error.value = null
    try {
      board = await connectWebBluetooth({ minWriteIntervalMs: 20 })
      offHit = board.onHit((hit) => {
        const dart = toDartHit(hit)
        if (dart) onHit(dart)
        void bestEffort(() => board?.highlightHit(hit))
      })
      offDisconnect = board.onDisconnect(() => {
        status.value = 'disconnected'
        board = null
      })
      status.value = 'connected'
    } catch (e) {
      error.value = messageOf(e)
      status.value = 'error'
    }
  }

  async function disconnect() {
    offHit?.()
    offDisconnect?.()
    const closing = board
    board = null
    status.value = 'disconnected'
    await bestEffort(() => closing?.disconnect())
  }

  onBeforeUnmount(() => void disconnect())
  return { status, error, supported, connect, disconnect }
}
