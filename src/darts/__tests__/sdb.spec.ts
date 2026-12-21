import { describe, expect, it } from 'vitest'
import { FRAME_LENGTH, REPEAT_WINDOW_MS, SdbDecoder } from '../sdb'
import { hitTest } from '../geometry'

const INNER = 0x0a
const TREBLE = 0x0b
const OUTER = 0x0c
const DOUBLE = 0x0d

/** A frame as the board sends it: counter(4) + 2 unused + ring + ones + tens + checksum. */
function frame(ring: number, ones: number, tens: number, counter = 1, checksum?: number): number[] {
  return [0, 0, 0, counter, 0xaa, 0xbb, ring, ones, tens, checksum ?? (ring + ones + tens) & 0xff]
}
const ofNumber = (ring: number, n: number, counter = 1) => frame(ring, n % 10, Math.floor(n / 10), counter)

function decoder(start = 0) {
  let now = start
  const d = new SdbDecoder(() => now)
  return { d, at: (ms: number) => void (now = ms) }
}

describe('SdbDecoder: numbered beds', () => {
  const rings = [
    { name: 'inner single', ring: INNER, ringName: 'single', mult: 1, label: (n: number) => `${n}` },
    { name: 'outer single', ring: OUTER, ringName: 'single', mult: 1, label: (n: number) => `${n}` },
    { name: 'treble', ring: TREBLE, ringName: 'treble', mult: 3, label: (n: number) => `T${n}` },
    { name: 'double', ring: DOUBLE, ringName: 'double', mult: 2, label: (n: number) => `D${n}` },
  ]

  for (const r of rings) {
    it(`decodes every number 1-20 in the ${r.name} ring`, () => {
      for (let n = 1; n <= 20; n++) {
        const { d } = decoder()
        expect(d.decode(ofNumber(r.ring, n))).toEqual({
          kind: 'dart',
          hit: { ring: r.ringName, sector: n, multiplier: r.mult, score: n * r.mult, label: r.label(n) },
        })
      }
    })
  }

  it('agrees with the on-screen scoring for the same bed', () => {
    // a treble 20 on the physical board scores the same as a click in the treble 20 on screen
    const onScreen = hitTest(0, -103)
    const { d } = decoder()
    expect(d.decode(ofNumber(TREBLE, 20))).toEqual({ kind: 'dart', hit: onScreen })
  })

  it('splits two-digit numbers into tens and ones', () => {
    expect(decoder().d.decode(frame(TREBLE, 9, 1))).toMatchObject({ hit: { sector: 19, score: 57 } })
    expect(decoder().d.decode(frame(DOUBLE, 0, 1))).toMatchObject({ hit: { sector: 10, score: 20 } })
  })
})

describe('SdbDecoder: bulls', () => {
  it('decodes the outer bull as 25', () => {
    expect(decoder().d.decode(frame(OUTER, 0x00, 0x0e))).toEqual({
      kind: 'dart',
      hit: { ring: 'outerBull', sector: 25, multiplier: 1, score: 25, label: '25' },
    })
  })

  it('decodes the bullseye as 50', () => {
    expect(decoder().d.decode(frame(DOUBLE, 0x00, 0x0f))).toEqual({
      kind: 'dart',
      hit: { ring: 'bull', sector: 25, multiplier: 2, score: 50, label: 'Bullseye' },
    })
  })

  it('rejects bull codes in the wrong ring', () => {
    expect(decoder().d.decode(frame(TREBLE, 0x00, 0x0e))).toEqual({ kind: 'invalid' })
    expect(decoder().d.decode(frame(INNER, 0x00, 0x0f))).toEqual({ kind: 'invalid' })
  })
})

describe('SdbDecoder: buttons', () => {
  it('reports the next-player button', () => {
    expect(decoder().d.decode(frame(0, 0, 0xff))).toEqual({ kind: 'next-player' })
  })

  it.each([
    ['long press', 0xcc],
    ['cancel', 0xdd],
    ['miss or button release', 0xee],
  ])('ignores %s', (_name, tens) => {
    expect(decoder().d.decode(frame(0, 0, tens))).toEqual({ kind: 'ignored' })
  })

  it('rejects an unknown button code', () => {
    expect(decoder().d.decode(frame(0, 0, 0x12))).toEqual({ kind: 'invalid' })
  })
})

describe('SdbDecoder: invalid frames', () => {
  it.each([
    ['empty', []],
    ['too short', [1, 2, 3]],
    ['too long', [...ofNumber(TREBLE, 20), 0]],
  ])('rejects a frame that is %s', (_name, bytes) => {
    expect(decoder().d.decode(bytes)).toEqual({ kind: 'invalid' })
  })

  it('has a frame length of 10', () => {
    expect(FRAME_LENGTH).toBe(10)
    expect(ofNumber(TREBLE, 20)).toHaveLength(FRAME_LENGTH)
  })

  it('rejects a bad checksum', () => {
    expect(decoder().d.decode(frame(TREBLE, 0, 2, 1, 0x00))).toEqual({ kind: 'invalid' })
  })

  it('computes the checksum modulo 256', () => {
    // 0xF0 + 0xF0 + 0x20 = 0x1D0 -> 0xD0; a valid checksum but an unknown ring/number
    expect(decoder().d.decode(frame(0xf0, 0xf0, 0x20))).toEqual({ kind: 'invalid' })
  })

  it.each([
    ['number 0', frame(TREBLE, 0, 0)],
    ['number 21', frame(TREBLE, 1, 2)],
    ['number 30', frame(TREBLE, 0, 3)],
    ['ones digit above 9', frame(TREBLE, 12, 0)],
    ['unknown ring 0x0E', frame(0x0e, 5, 0)],
    ['unknown ring 0x09', frame(0x09, 5, 0)],
  ])('rejects a valid-checksum frame with %s', (_name, bytes) => {
    expect(decoder().d.decode(bytes)).toEqual({ kind: 'invalid' })
  })

  it('ignores the unused bytes and the counter value', () => {
    const a = [9, 9, 9, 9, 1, 2, TREBLE, 0, 2, TREBLE + 2]
    expect(decoder().d.decode(a)).toMatchObject({ kind: 'dart', hit: { label: 'T20' } })
  })
})

describe('SdbDecoder: repeated frames', () => {
  it('ignores an identical frame within a second', () => {
    const { d, at } = decoder(1000)
    expect(d.decode(ofNumber(TREBLE, 20)).kind).toBe('dart')
    at(1000 + REPEAT_WINDOW_MS - 1)
    expect(d.decode(ofNumber(TREBLE, 20))).toEqual({ kind: 'ignored' })
  })

  it('accepts the same frame again after a second', () => {
    const { d, at } = decoder(1000)
    d.decode(ofNumber(TREBLE, 20))
    at(1000 + REPEAT_WINDOW_MS)
    expect(d.decode(ofNumber(TREBLE, 20)).kind).toBe('dart')
  })

  it('counts two real darts in the same bed when their counters differ', () => {
    const { d, at } = decoder(1000)
    expect(d.decode(ofNumber(TREBLE, 20, 1)).kind).toBe('dart')
    at(1200)
    expect(d.decode(ofNumber(TREBLE, 20, 2)).kind).toBe('dart')
  })

  it('does not treat a different bed as a repeat', () => {
    const { d } = decoder(1000)
    d.decode(ofNumber(TREBLE, 20))
    expect(d.decode(ofNumber(TREBLE, 19)).kind).toBe('dart')
  })

  it('does not repeat-suppress an invalid frame that was never accepted, and keeps the last good one', () => {
    const { d } = decoder(1000)
    d.decode(ofNumber(TREBLE, 20))
    expect(d.decode([1, 2, 3])).toEqual({ kind: 'invalid' })
    expect(d.decode(ofNumber(TREBLE, 20))).toEqual({ kind: 'ignored' }) // still within the window
  })

  it('suppresses a repeated next-player press as well', () => {
    const { d } = decoder(1000)
    expect(d.decode(frame(0, 0, 0xff)).kind).toBe('next-player')
    expect(d.decode(frame(0, 0, 0xff)).kind).toBe('ignored')
  })

  it('uses the real clock by default', () => {
    const d = new SdbDecoder()
    expect(d.decode(ofNumber(TREBLE, 20)).kind).toBe('dart')
    expect(d.decode(ofNumber(TREBLE, 20)).kind).toBe('ignored')
  })
})
