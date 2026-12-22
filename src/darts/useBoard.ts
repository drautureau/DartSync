import { computed, onBeforeUnmount, ref } from 'vue'
import { connectWebBluetooth, SERVICE_UUID as GRANBOARD_SERVICE_UUID, type GranboardClient } from 'granboard'
import type { DartHit } from './geometry'
import { toDartHit } from './granboardAdapter'
import { bestEffort, hasWebBluetooth, messageOf, type BoardStatus } from './boardConnection'
import { SDB_DEVICE_NAME_PREFIX, SDB_SERVICE_UUID } from './sdb'
import { connectSdb, type SdbClient } from './sdbConnection'

export type BoardKind = 'granboard' | 'canaveral'

const BOARD_NAMES: Record<BoardKind, string> = {
  granboard: 'Granboard',
  canaveral: 'Canaveral ED 900',
}

/** A device the user picked in the browser's Bluetooth dialog. */
export interface PickedDevice {
  name?: string
}

export interface BoardHandlers {
  onHit: (hit: DartHit) => void
  /** The Canaveral's red "next player" button was pressed. */
  onNextPlayer: () => void
}

/** The three browser-facing steps, replaceable in tests. */
export interface BoardDeps {
  pick(): Promise<PickedDevice>
  openGranboard(device: PickedDevice): Promise<GranboardClient>
  openSdb(device: PickedDevice): Promise<SdbClient>
}

export const kindOf = (device: PickedDevice): BoardKind =>
  device.name?.startsWith(SDB_DEVICE_NAME_PREFIX) ? 'canaveral' : 'granboard'

/** Both drivers ask for a device themselves; hand them the one the user already picked. */
const alreadyPicked = (device: PickedDevice) => ({ requestDevice: async () => device as never })

type RequestDevice = { requestDevice(options: unknown): Promise<PickedDevice> }

/** One browser dialog that lists every supported board (Granboard and SDBplay boards such as the ED 900). */
export function pickDevice(bluetooth: RequestDevice = (navigator as unknown as { bluetooth: RequestDevice }).bluetooth) {
  return bluetooth.requestDevice({
    filters: [{ services: [GRANBOARD_SERVICE_UUID] }, { namePrefix: SDB_DEVICE_NAME_PREFIX }],
    optionalServices: [GRANBOARD_SERVICE_UUID, SDB_SERVICE_UUID],
  })
}

const defaultDeps: BoardDeps = {
  pick: () => pickDevice(),
  openGranboard: (device) => connectWebBluetooth({ minWriteIntervalMs: 20, bluetooth: alreadyPicked(device) }),
  openSdb: (device) => connectSdb(alreadyPicked(device) as never),
}

interface Connection {
  kind: BoardKind
  close(): Promise<void>
}

/**
 * Connect to a Granboard or a Canaveral ED 900 with a single button, over Web Bluetooth
 * (Chrome/Edge/Opera). `connect` must be called from a user gesture such as a click.
 */
export function useBoard({ onHit, onNextPlayer }: BoardHandlers, deps: BoardDeps = defaultDeps) {
  const status = ref<BoardStatus>('idle')
  const error = ref<string | null>(null)
  const kind = ref<BoardKind | null>(null)
  const supported = hasWebBluetooth()
  let connection: Connection | null = null
  const unsubscribers: (() => void)[] = []

  const release = () => unsubscribers.splice(0).forEach((off) => off())

  function dropped() {
    release()
    status.value = 'disconnected'
    kind.value = null
    connection = null
  }

  function wireGranboard(client: GranboardClient): Connection {
    unsubscribers.push(
      client.onHit((hit) => {
        const dart = toDartHit(hit)
        if (dart) onHit(dart)
        void bestEffort(() => client.highlightHit(hit))
      }),
      client.onDisconnect(dropped),
    )
    return { kind: 'granboard', close: () => client.disconnect() }
  }

  function wireSdb(client: SdbClient): Connection {
    unsubscribers.push(
      client.onEvent((event) => {
        if (event.kind === 'dart') onHit(event.hit)
        else if (event.kind === 'next-player') onNextPlayer()
      }),
      client.onDisconnect(dropped),
    )
    return { kind: 'canaveral', close: () => client.disconnect() }
  }

  async function connect() {
    if (connection) await disconnect()
    status.value = 'connecting'
    error.value = null
    try {
      const device = await deps.pick()
      connection =
        kindOf(device) === 'canaveral'
          ? wireSdb(await deps.openSdb(device))
          : wireGranboard(await deps.openGranboard(device))
      kind.value = connection.kind
      status.value = 'connected'
    } catch (e) {
      error.value = messageOf(e)
      status.value = 'error'
    }
  }

  async function disconnect() {
    release()
    const closing = connection
    connection = null
    kind.value = null
    status.value = 'disconnected'
    await bestEffort(() => closing?.close())
  }

  onBeforeUnmount(() => void disconnect())

  /** Name of the connected board, or null. */
  const boardName = computed(() => (kind.value ? BOARD_NAMES[kind.value] : null))
  return { status, error, supported, boardName, connect, disconnect }
}
