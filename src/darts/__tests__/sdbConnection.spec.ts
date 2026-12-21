import { describe, expect, it, vi } from 'vitest'
import { connectSdb, type BluetoothLike } from '../sdbConnection'
import { SDB_NOTIFY_UUID, SDB_SERVICE_UUID, SdbDecoder, type SdbEvent } from '../sdb'

const T20 = [0, 0, 0, 1, 0, 0, 0x0b, 0, 2, 0x0d] // treble 20
const NEXT = [0, 0, 0, 2, 0, 0, 0, 0, 0xff, 0xff]

class FakeCharacteristic extends EventTarget {
  value: DataView | null = null
  startNotifications = vi.fn(async () => {})
  /** Simulate the board notifying `bytes`, optionally inside a larger buffer like a real stack may do. */
  notify(bytes: number[], padded = false) {
    if (padded) {
      const buf = new Uint8Array(bytes.length + 5)
      buf.set(bytes, 3)
      this.value = new DataView(buf.buffer, 3, bytes.length)
    } else {
      this.value = new DataView(Uint8Array.from(bytes).buffer)
    }
    this.dispatchEvent(new Event('characteristicvaluechanged'))
  }
}

function fakeBoard({ gatt = true, name = 'SDB-BT' as string | null } = {}) {
  const characteristic = new FakeCharacteristic()
  const getCharacteristic = vi.fn(async () => characteristic)
  const getPrimaryService = vi.fn(async () => ({ getCharacteristic }))
  const gattServer = {
    connected: true,
    connect: vi.fn(async () => ({ getPrimaryService })),
    disconnect: vi.fn(() => void (gattServer.connected = false)),
  }
  const device = Object.assign(new EventTarget(), { name: name ?? undefined, gatt: gatt ? gattServer : undefined })
  const requestDevice = vi.fn(async () => device)
  return { bluetooth: { requestDevice } as unknown as BluetoothLike, characteristic, device, gattServer, requestDevice, getPrimaryService, getCharacteristic }
}

const decoderAt = () => new SdbDecoder(() => 0)

describe('connectSdb', () => {
  it('asks the browser for an SDB board and its service', async () => {
    const b = fakeBoard()
    await connectSdb(b.bluetooth, decoderAt())
    expect(b.requestDevice).toHaveBeenCalledWith({
      filters: [{ namePrefix: 'SDB' }],
      optionalServices: [SDB_SERVICE_UUID],
    })
  })

  it('connects GATT, finds the notify characteristic and starts notifications', async () => {
    const b = fakeBoard()
    await connectSdb(b.bluetooth, decoderAt())
    expect(b.gattServer.connect).toHaveBeenCalled()
    expect(b.getPrimaryService).toHaveBeenCalledWith(SDB_SERVICE_UUID)
    expect(b.getCharacteristic).toHaveBeenCalledWith(SDB_NOTIFY_UUID)
    expect(b.characteristic.startNotifications).toHaveBeenCalled()
  })

  it('reports the device name, with a fallback', async () => {
    expect((await connectSdb(fakeBoard().bluetooth, decoderAt())).deviceName).toBe('SDB-BT')
    expect((await connectSdb(fakeBoard({ name: null }).bluetooth, decoderAt())).deviceName).toBe('SDB board')
  })

  it('decodes notifications into events for every listener', async () => {
    const b = fakeBoard()
    const client = await connectSdb(b.bluetooth, decoderAt())
    const one: SdbEvent[] = []
    const two: SdbEvent[] = []
    client.onEvent((e) => one.push(e))
    client.onEvent((e) => two.push(e))
    b.characteristic.notify(T20)
    b.characteristic.notify(NEXT)
    expect(one.map((e) => e.kind)).toEqual(['dart', 'next-player'])
    expect(two).toEqual(one)
    expect(one[0]).toMatchObject({ hit: { label: 'T20', score: 60 } })
  })

  it('reads notifications that are a view into a larger buffer', async () => {
    const b = fakeBoard()
    const client = await connectSdb(b.bluetooth, decoderAt())
    const seen: SdbEvent[] = []
    client.onEvent((e) => seen.push(e))
    b.characteristic.notify(T20, true)
    expect(seen[0]).toMatchObject({ kind: 'dart', hit: { label: 'T20' } })
  })

  it('reports garbage frames as invalid events instead of throwing', async () => {
    const b = fakeBoard()
    const client = await connectSdb(b.bluetooth, decoderAt())
    const seen: SdbEvent[] = []
    client.onEvent((e) => seen.push(e))
    b.characteristic.notify([1, 2, 3])
    expect(seen).toEqual([{ kind: 'invalid' }])
  })

  it('ignores a notification event that carries no value', async () => {
    const b = fakeBoard()
    const client = await connectSdb(b.bluetooth, decoderAt())
    const cb = vi.fn()
    client.onEvent(cb)
    b.characteristic.value = null
    b.characteristic.dispatchEvent(new Event('characteristicvaluechanged'))
    expect(cb).not.toHaveBeenCalled()
  })

  it('stops calling a listener after it unsubscribes', async () => {
    const b = fakeBoard()
    const client = await connectSdb(b.bluetooth, decoderAt())
    const cb = vi.fn()
    const off = client.onEvent(cb)
    off()
    b.characteristic.notify(T20)
    expect(cb).not.toHaveBeenCalled()
  })

  it('tells listeners when the board disconnects, and supports unsubscribing', async () => {
    const b = fakeBoard()
    const client = await connectSdb(b.bluetooth, decoderAt())
    const cb = vi.fn()
    const gone = vi.fn()
    client.onDisconnect(cb)
    client.onDisconnect(gone)()
    b.device.dispatchEvent(new Event('gattserverdisconnected'))
    expect(cb).toHaveBeenCalledTimes(1)
    expect(gone).not.toHaveBeenCalled()
  })

  it('disconnects: stops listening and closes GATT while it is connected', async () => {
    const b = fakeBoard()
    const client = await connectSdb(b.bluetooth, decoderAt())
    const cb = vi.fn()
    client.onEvent(cb)
    await client.disconnect()
    expect(b.gattServer.disconnect).toHaveBeenCalled()
    b.characteristic.notify(T20)
    expect(cb).not.toHaveBeenCalled()
  })

  it('does not close GATT again if the board is already disconnected', async () => {
    const b = fakeBoard()
    const client = await connectSdb(b.bluetooth, decoderAt())
    b.gattServer.connected = false
    await client.disconnect()
    expect(b.gattServer.disconnect).not.toHaveBeenCalled()
  })

  it('fails clearly when the device has no GATT server', async () => {
    await expect(connectSdb(fakeBoard({ gatt: false }).bluetooth, decoderAt())).rejects.toThrow(/GATT/)
  })

  it('passes on a cancelled pairing dialog', async () => {
    const bluetooth = {
      requestDevice: vi.fn(async () => {
        throw new DOMException('User cancelled the requestDevice() chooser.', 'NotFoundError')
      }),
    } as unknown as BluetoothLike
    await expect(connectSdb(bluetooth, decoderAt())).rejects.toThrow(/cancelled/)
  })

  it('fails when the board does not have the expected service', async () => {
    const b = fakeBoard()
    b.getPrimaryService.mockRejectedValueOnce(new Error('No Services matching UUID'))
    await expect(connectSdb(b.bluetooth, decoderAt())).rejects.toThrow(/No Services/)
  })
})
