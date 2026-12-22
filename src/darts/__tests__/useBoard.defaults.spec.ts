// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pickDevice, useBoard } from '../useBoard'
import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'

const m = vi.hoisted(() => ({ connectWebBluetooth: vi.fn(), connectSdb: vi.fn() }))
vi.mock('granboard', async (original) => ({
  ...(await original<typeof import('granboard')>()),
  connectWebBluetooth: m.connectWebBluetooth,
}))
vi.mock('../sdbConnection', () => ({ connectSdb: m.connectSdb }))

const GRANBOARD_SERVICE = '442f1570-8a00-9a28-cbe1-e1d4212d53eb'
const SDB_SERVICE = '0000fff0-0000-1000-8000-00805f9b34fb'

const granClient = () => ({ onHit: () => () => {}, onDisconnect: () => () => {}, highlightHit: vi.fn(), disconnect: vi.fn(async () => {}) })
const sdbClient = () => ({ deviceName: 'SDB-BT', onEvent: () => () => {}, onDisconnect: () => () => {}, disconnect: vi.fn(async () => {}) })

function mountBoard() {
  let api!: ReturnType<typeof useBoard>
  mount(
    defineComponent({
      setup() {
        api = useBoard({ onHit: vi.fn(), onNextPlayer: vi.fn() })
        return () => null
      },
    }),
  )
  return api
}

beforeEach(() => {
  m.connectWebBluetooth.mockReset().mockImplementation(async () => granClient())
  m.connectSdb.mockReset().mockImplementation(async () => sdbClient())
})
afterEach(() => Reflect.deleteProperty(navigator, 'bluetooth'))

describe('pickDevice', () => {
  it('shows one dialog that lists Granboards and SDB boards', async () => {
    const requestDevice = vi.fn(async () => ({ name: 'x' }))
    await pickDevice({ requestDevice })
    expect(requestDevice).toHaveBeenCalledWith({
      filters: [{ services: [GRANBOARD_SERVICE] }, { namePrefix: 'SDB' }],
      optionalServices: [GRANBOARD_SERVICE, SDB_SERVICE],
    })
  })

  it('uses the browser Bluetooth by default', async () => {
    const requestDevice = vi.fn(async () => ({ name: 'x' }))
    Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice }, configurable: true })
    expect(await pickDevice()).toEqual({ name: 'x' })
  })
})

describe('useBoard with the real drivers', () => {
  it('opens the Granboard driver with the device the user picked', async () => {
    const device = { name: 'GRANBOARD' }
    const requestDevice = vi.fn(async () => device)
    Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice }, configurable: true })
    const api = mountBoard()
    await api.connect()
    expect(requestDevice).toHaveBeenCalledTimes(1) // one dialog, not two
    const options = m.connectWebBluetooth.mock.calls[0]![0]
    expect(options.minWriteIntervalMs).toBe(20)
    expect(await options.bluetooth.requestDevice()).toBe(device) // the driver gets the same device
    expect(m.connectSdb).not.toHaveBeenCalled()
    expect(api.boardName.value).toBe('Granboard')
  })

  it('opens the SDB driver with the device the user picked', async () => {
    const device = { name: 'SDB-BT' }
    const requestDevice = vi.fn(async () => device)
    Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice }, configurable: true })
    const api = mountBoard()
    await api.connect()
    expect(requestDevice).toHaveBeenCalledTimes(1)
    expect(await m.connectSdb.mock.calls[0]![0].requestDevice()).toBe(device)
    expect(m.connectWebBluetooth).not.toHaveBeenCalled()
    expect(api.boardName.value).toBe('Canaveral ED 900')
  })
})
