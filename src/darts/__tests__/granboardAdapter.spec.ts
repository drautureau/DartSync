import { describe, expect, it } from 'vitest'
import { toDartHit } from '../granboardAdapter'

describe('toDartHit', () => {
  it('maps a triple', () => {
    expect(toDartHit({ ring: 'triple', number: 20, multiplier: 3, score: 60 })).toMatchObject({
      ring: 'treble', sector: 20, score: 60, label: 'T20',
    })
  })
  it('maps inner and outer singles', () => {
    expect(toDartHit({ ring: 'inner', number: 5, multiplier: 1, score: 5 })).toMatchObject({ ring: 'single', label: '5' })
    expect(toDartHit({ ring: 'outer', number: 5, multiplier: 1, score: 5 })).toMatchObject({ ring: 'single', label: '5' })
  })
  it('maps a double', () => {
    expect(toDartHit({ ring: 'double', number: 16, multiplier: 2, score: 32 })).toMatchObject({ label: 'D16', score: 32 })
  })
  it('maps bulls', () => {
    expect(toDartHit({ ring: 'bull', number: 25, multiplier: 1, score: 25 })).toMatchObject({ ring: 'outerBull', score: 25 })
    expect(toDartHit({ ring: 'double_bull', number: 25, multiplier: 2, score: 50 })).toMatchObject({ ring: 'bull', score: 50, label: 'Bullseye' })
  })
  it('maps a miss', () => {
    expect(toDartHit({ ring: 'miss', number: null, multiplier: 0, score: 0 })).toMatchObject({ label: 'Miss', score: 0 })
  })
  it('ignores the reset button', () => {
    expect(toDartHit({ ring: 'button', number: null, multiplier: 0, score: 0 })).toBeNull()
  })
})
