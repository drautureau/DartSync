import { SDB_DEVICE_NAME_PREFIX, SDB_NOTIFY_UUID, SDB_SERVICE_UUID, SdbDecoder, type SdbEvent } from './sdb'

/** The small part of the Web Bluetooth API used here (no extra type package needed). */
export interface BluetoothCharacteristicLike {
  value?: DataView | null
  startNotifications(): Promise<unknown>
  stopNotifications?(): Promise<unknown>
  addEventListener(type: 'characteristicvaluechanged', listener: (e: Event) => void): void
  removeEventListener(type: 'characteristicvaluechanged', listener: (e: Event) => void): void
}
export interface BluetoothDeviceLike {
  name?: string
  gatt?: {
    connected: boolean
    connect(): Promise<{
      getPrimaryService(uuid: string): Promise<{ getCharacteristic(uuid: string): Promise<BluetoothCharacteristicLike> }>
    }>
    disconnect(): void
  }
  addEventListener(type: 'gattserverdisconnected', listener: () => void): void
  removeEventListener(type: 'gattserverdisconnected', listener: () => void): void
}
export interface BluetoothLike {
  requestDevice(options: {
    filters: { namePrefix: string }[]
    optionalServices: string[]
  }): Promise<BluetoothDeviceLike>
}

export interface SdbClient {
  deviceName: string
  onEvent(cb: (event: SdbEvent) => void): () => void
  onDisconnect(cb: () => void): () => void
  disconnect(): Promise<void>
}

const NO_GATT = 'This device does not offer a Bluetooth GATT connection'

/**
 * Pair with a board that works with the SDBplay app (for example the Canaveral ED 900) and
 * listen to its hits. Must run from a user gesture; the browser shows its own pairing dialog.
 */
export async function connectSdb(
  bluetooth: BluetoothLike = (navigator as unknown as { bluetooth: BluetoothLike }).bluetooth,
  decoder: SdbDecoder = new SdbDecoder(),
): Promise<SdbClient> {
  const device = await bluetooth.requestDevice({
    filters: [{ namePrefix: SDB_DEVICE_NAME_PREFIX }],
    optionalServices: [SDB_SERVICE_UUID],
  })
  if (!device.gatt) throw new Error(NO_GATT)
  const server = await device.gatt.connect()
  const service = await server.getPrimaryService(SDB_SERVICE_UUID)
  const characteristic = await service.getCharacteristic(SDB_NOTIFY_UUID)

  const eventListeners = new Set<(event: SdbEvent) => void>()
  const onValue = () => {
    const view = characteristic.value
    if (!view) return
    const event = decoder.decode(new Uint8Array(view.buffer, view.byteOffset, view.byteLength))
    eventListeners.forEach((cb) => cb(event))
  }
  characteristic.addEventListener('characteristicvaluechanged', onValue)
  await characteristic.startNotifications()

  return {
    deviceName: device.name ?? 'SDB board',
    onEvent(cb) {
      eventListeners.add(cb)
      return () => void eventListeners.delete(cb)
    },
    onDisconnect(cb) {
      device.addEventListener('gattserverdisconnected', cb)
      return () => device.removeEventListener('gattserverdisconnected', cb)
    },
    async disconnect() {
      characteristic.removeEventListener('characteristicvaluechanged', onValue)
      eventListeners.clear()
      if (device.gatt?.connected) device.gatt.disconnect()
    },
  }
}
