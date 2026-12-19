import { describe, expect, it } from 'vitest'
import { decodeHit, SEGMENT_CODES } from 'granboard'
import { toDartHit } from '../granboardAdapter'
import { SECTORS } from '../geometry'

/** What the board sends: the dash-joined code is the notification's bytes, e.g. "51-46-52-64". */
const bytesOf = (code: string) => Uint8Array.from(code.split('-').map(Number))
const codeOf = (id: string) => Object.entries(SEGMENT_CODES).find(([, v]) => v === id)![0]
const decode = (id: string) => toDartHit(decodeHit(bytesOf(codeOf(id)))!)

/** Independent oracle: what a segment id should score, derived from the id itself. */
function expected(id: string) {
  const m = /^(INNER|OUTER|TRP|DBL)_(\d+)$/.exec(id)!
  const n = Number(m[2])
  switch (m[1]) {
    case 'TRP':
      return { ring: 'treble', sector: n, multiplier: 3, score: n * 3, label: `T${n}` }
    case 'DBL':
      return { ring: 'double', sector: n, multiplier: 2, score: n * 2, label: `D${n}` }
    default:
      return { ring: 'single', sector: n, multiplier: 1, score: n, label: `${n}` }
  }
}

const ids = Object.values(SEGMENT_CODES)
const numbered = ids.filter((id) => /^(INNER|OUTER|TRP|DBL)_\d+$/.test(id))

describe('Granboard code table', () => {
  it('has 84 codes: 4 rings x 20 numbers, bull, double bull, miss and the reset button', () => {
    expect(Object.keys(SEGMENT_CODES)).toHaveLength(84)
    expect(numbered).toHaveLength(80)
    expect(new Set(ids).size).toBe(84) // no two codes map to the same segment
  })

  it('covers all 4 rings of every number on the board', () => {
    for (const n of SECTORS) {
      for (const ring of ['INNER', 'OUTER', 'TRP', 'DBL']) expect(ids).toContain(`${ring}_${n}`)
    }
  })

  it('uses ASCII bytes ending in "@" (64), as documented', () => {
    for (const code of Object.keys(SEGMENT_CODES)) {
      const bytes = bytesOf(code)
      expect(bytes.at(-1)).toBe(64)
      expect(bytes.every((b) => b >= 32 && b < 127)).toBe(true)
      expect([4, 5]).toContain(bytes.length)
    }
  })
})

describe('decoding board notifications into DartHits', () => {
  it.each(numbered)('%s decodes to the right ring, sector and score', (id) => {
    expect(decode(id)).toEqual(expected(id))
  })

  it('decodes the documented example bytes [51,46,52,64] as a treble 20', () => {
    expect(toDartHit(decodeHit(Uint8Array.from([51, 46, 52, 64]))!)).toMatchObject({
      ring: 'treble', sector: 20, multiplier: 3, score: 60, label: 'T20',
    })
  })

  it('decodes the single bull as 25 and the double bull as the bullseye (50)', () => {
    expect(decode('BULL')).toMatchObject({ ring: 'outerBull', sector: 25, multiplier: 1, score: 25, label: '25' })
    expect(decode('DBL_BULL')).toMatchObject({ ring: 'bull', sector: 25, multiplier: 2, score: 50, label: 'Bullseye' })
  })

  it('decodes a miss as a zero-point dart', () => {
    expect(decode('MISS')).toMatchObject({ label: 'Miss', score: 0, multiplier: 0, sector: 0 })
  })

  it('ignores the reset button', () => {
    expect(decode('RESET_BUTTON')).toBeNull()
  })

  it('gives every decodable segment a score between 0 and 60 that matches multiplier x sector', () => {
    for (const code of Object.keys(SEGMENT_CODES)) {
      const hit = toDartHit(decodeHit(bytesOf(code))!)
      if (!hit) continue
      expect(hit.score).toBeGreaterThanOrEqual(0)
      expect(hit.score).toBeLessThanOrEqual(60)
      if (hit.sector !== 0 && hit.ring !== 'bull') expect(hit.score).toBe(hit.sector * hit.multiplier)
    }
  })

  it('returns null for bytes the board table does not know', () => {
    expect(decodeHit(Uint8Array.from([1, 2, 3]))).toBeNull()
    expect(decodeHit(Uint8Array.from([]))).toBeNull()
  })

  it('accepts the containers a BLE stack delivers (DataView, ArrayBuffer, plain array)', () => {
    const bytes = bytesOf(codeOf('DBL_20'))
    const asDataView = new DataView(bytes.buffer.slice(0) as ArrayBuffer)
    const results = [asDataView, bytes.buffer.slice(0) as ArrayBuffer, Array.from(bytes)].map((d) => decodeHit(d)?.id)
    expect(results).toEqual(['DBL_20', 'DBL_20', 'DBL_20'])
  })

  it('handles notifications that are a view into a larger buffer', () => {
    const bytes = bytesOf(codeOf('TRP_19'))
    const padded = new Uint8Array(bytes.length + 6)
    padded.set(bytes, 3)
    expect(decodeHit(new DataView(padded.buffer, 3, bytes.length))?.id).toBe('TRP_19')
  })
})
