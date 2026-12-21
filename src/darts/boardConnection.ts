export type BoardStatus = 'idle' | 'connecting' | 'connected' | 'disconnected' | 'error'

/** Message of anything thrown, including browser errors that are not `instanceof Error` (other realms). */
export function messageOf(e: unknown): string {
  return e && typeof e === 'object' && 'message' in e ? String((e as { message: unknown }).message) : String(e)
}

/** Run a Bluetooth call whose failure must not break the game (LED feedback, closing a dead connection). */
export async function bestEffort(fn: () => unknown): Promise<void> {
  try {
    await fn()
  } catch {
    // ignored on purpose
  }
}

export const hasWebBluetooth = () => typeof navigator !== 'undefined' && 'bluetooth' in navigator
