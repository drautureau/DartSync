import { onBeforeUnmount, ref } from 'vue'
import { connectWebBluetooth, type GranboardClient } from 'granboard'
import type { DartHit } from './geometry'
import { toDartHit } from './granboardAdapter'

export type GranboardStatus = 'idle' | 'connecting' | 'connected' | 'disconnected' | 'error'

/** Message of anything thrown, including browser errors that are not `instanceof Error` (other realms). */
function messageOf(e: unknown): string {
  return e && typeof e === 'object' && 'message' in e ? String((e as { message: unknown }).message) : String(e)
}

/** Run a Bluetooth call whose failure must not break the game (LED feedback, closing a dead connection). */
async function bestEffort(fn: () => unknown): Promise<void> {
  try {
    await fn()
  } catch {
    // ignored on purpose
  }
}

/**
 * Connect to a Granboard over Web Bluetooth (Chrome/Edge/Opera).
 * `connect` must be called from a user gesture such as a click.
 */
export function useGranboard(onHit: (hit: DartHit) => void) {
  const status = ref<GranboardStatus>('idle')
  const error = ref<string | null>(null)
  const supported = typeof navigator !== 'undefined' && 'bluetooth' in navigator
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
