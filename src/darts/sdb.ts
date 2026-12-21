import { type DartHit } from './geometry'

/**
 * Frames of boards that work with the SDBplay app, such as the Canaveral ED 900 of Decathlon.
 *
 * Protocol facts come from the community project "HomeDarts for Autodarts", which marks them
 * experimental (not yet checked on every bed of a real board). The board advertises itself as
 * `SDB-BT` and notifies one 10-byte frame per hit:
 *
 *   bytes 0-3  counter          bytes 4-5  unused here
 *   byte 6     ring             byte 7     ones of the number
 *   byte 8     tens of number   byte 9     checksum = (ring + ones + tens) & 0xFF
 *
 * Rings: 0x0A inner single, 0x0B treble, 0x0C outer single, 0x0D double.
 * Ring 0x0C, number 0 and tens 0x0E is the outer bull; ring 0x0D, 0, 0x0F the bullseye.
 * Ring 0 and ones 0 is a button: tens 0xFF is "next player"; 0xCC (long press), 0xDD (cancel) and
 * 0xEE (miss, or a button released) carry no dart. The board may send a frame twice within a second.
 */
export const SDB_SERVICE_UUID = '0000fff0-0000-1000-8000-00805f9b34fb'
export const SDB_NOTIFY_UUID = '0000fff1-0000-1000-8000-00805f9b34fb'
export const SDB_DEVICE_NAME_PREFIX = 'SDB'
export const FRAME_LENGTH = 10
export const REPEAT_WINDOW_MS = 1000

const RING = { inner: 0x0a, treble: 0x0b, outer: 0x0c, double: 0x0d } as const
const BUTTON_NEXT_PLAYER = 0xff
const BUTTONS_WITHOUT_DART = [0xcc, 0xdd, 0xee]

export type SdbEvent =
  | { kind: 'dart'; hit: DartHit }
  | { kind: 'next-player' }
  | { kind: 'ignored' } // a repeated frame or a button that enters nothing
  | { kind: 'invalid' } // wrong length, bad checksum or an unknown code

const INVALID: SdbEvent = { kind: 'invalid' }
const IGNORED: SdbEvent = { kind: 'ignored' }

const dart = (hit: DartHit): SdbEvent => ({ kind: 'dart', hit })

function numberedHit(ring: number, n: number): DartHit | null {
  if (n < 1 || n > 20) return null
  if (ring === RING.treble) return { ring: 'treble', sector: n, multiplier: 3, score: n * 3, label: `T${n}` }
  if (ring === RING.double) return { ring: 'double', sector: n, multiplier: 2, score: n * 2, label: `D${n}` }
  if (ring === RING.inner || ring === RING.outer) {
    return { ring: 'single', sector: n, multiplier: 1, score: n, label: `${n}` }
  }
  return null
}

function bullHit(ring: number, ones: number, tens: number): DartHit | null {
  if (ones !== 0) return null
  if (ring === RING.outer && tens === 0x0e) return { ring: 'outerBull', sector: 25, multiplier: 1, score: 25, label: '25' }
  if (ring === RING.double && tens === 0x0f) return { ring: 'bull', sector: 25, multiplier: 2, score: 50, label: 'Bullseye' }
  return null
}

/** Decodes frames one by one; keeps the last frame so a repeat within a second is not counted twice. */
export class SdbDecoder {
  private last: { key: string; at: number } | null = null

  constructor(private readonly clock: () => number = () => Date.now()) {}

  decode(data: ArrayLike<number>): SdbEvent {
    if (data.length !== FRAME_LENGTH) return INVALID
    const bytes = Array.from(data)
    const [ring, ones, tens, checksum] = bytes.slice(6) as [number, number, number, number]
    if (checksum !== ((ring + ones + tens) & 0xff)) return INVALID

    const key = bytes.join(',')
    const now = this.clock()
    const repeated = this.last !== null && this.last.key === key && now - this.last.at < REPEAT_WINDOW_MS
    this.last = { key, at: now }
    if (repeated) return IGNORED

    if (ring === 0 && ones === 0) return this.button(tens)
    const bull = bullHit(ring, ones, tens)
    if (bull) return dart(bull)
    const hit = ones <= 9 && tens <= 2 ? numberedHit(ring, tens * 10 + ones) : null
    return hit ? dart(hit) : INVALID
  }

  private button(tens: number): SdbEvent {
    if (tens === BUTTON_NEXT_PLAYER) return { kind: 'next-player' }
    return BUTTONS_WITHOUT_DART.includes(tens) ? IGNORED : INVALID
  }
}
