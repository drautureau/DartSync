import type { DartHit } from './geometry'

// Kept free of runtime imports: the relay server (server/relay.ts) runs this file under Node as is.

/** What a board reports, as sent from the device next to the board to the devices that play. */
export type BoardMessage = { kind: 'dart'; hit: DartHit } | { kind: 'next-player' }

export type RemoteRole = 'host' | 'guest'

/** Largest message the relay accepts, in bytes. A dart is about 100. */
export const MAX_MESSAGE_BYTES = 512

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no 0/O, 1/I
const ROOM_LENGTH = 8
const ROOM_PATTERN = new RegExp(`^[${ROOM_ALPHABET}]{${ROOM_LENGTH}}$`)
const RINGS = ['single', 'double', 'treble', 'outerBull', 'bull']

export const isRoomCode = (code: string): boolean => ROOM_PATTERN.test(code)

/** An unguessable room code (about 40 bits): whoever knows it can watch the board. */
export function newRoomCode(random: (n: number) => Uint32Array = (n) => crypto.getRandomValues(new Uint32Array(n))): string {
  return Array.from(random(ROOM_LENGTH), (n) => ROOM_ALPHABET[n % ROOM_ALPHABET.length]).join('')
}

/** What people type: tolerate spaces and lower case. */
export const normalizeRoomCode = (text: string): string => text.replace(/\s+/g, '').toUpperCase()

export function relayAddress(server: string, room: string, role: RemoteRole): string {
  const url = new URL(server)
  url.searchParams.set('room', room)
  url.searchParams.set('role', role)
  return url.toString()
}

const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max

function isDartHit(v: unknown): v is DartHit {
  if (!v || typeof v !== 'object') return false
  const h = v as Record<string, unknown>
  return (
    typeof h.ring === 'string' && RINGS.includes(h.ring) &&
    isInt(h.sector, 0, 25) && isInt(h.multiplier, 0, 3) && isInt(h.score, 0, 60) &&
    typeof h.label === 'string' && h.label.length <= 8
  )
}

export const encodeMessage = (message: BoardMessage): string => JSON.stringify(message)

/** Parse what came over the network. Anything that is not a well-formed message is dropped (null). */
export function parseMessage(text: string): BoardMessage | null {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  if (!data || typeof data !== 'object') return null
  const m = data as Record<string, unknown>
  if (m.kind === 'next-player') return { kind: 'next-player' }
  if (m.kind === 'dart' && isDartHit(m.hit)) {
    const { ring, sector, multiplier, score, label } = m.hit // copy only the known fields
    return { kind: 'dart', hit: { ring, sector, multiplier, score, label } }
  }
  return null
}
