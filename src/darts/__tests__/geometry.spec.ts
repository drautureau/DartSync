import { describe, expect, it } from 'vitest'
import { hitTest, RADII, SECTORS } from '../geometry'

/** Point at `deg` degrees clockwise from the top, `r` mm from center. */
const polar = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180
  return { x: Math.sin(a) * r, y: -Math.cos(a) * r }
}
const hit = (deg: number, r: number) => {
  const p = polar(deg, r)
  return hitTest(p.x, p.y)
}

describe('hitTest', () => {
  it('scores the bullseye as 50', () => {
    expect(hitTest(0, 0)).toMatchObject({ ring: 'bull', score: 50, multiplier: 2 })
    expect(hitTest(RADII.bull - 0.1, 0).score).toBe(50)
  })

  it('scores the outer bull as 25', () => {
    expect(hitTest(RADII.bull + 0.1, 0)).toMatchObject({ ring: 'outerBull', score: 25 })
    expect(hitTest(0, RADII.outerBull - 0.1).score).toBe(25)
  })

  it('scores single areas inside and outside the treble ring', () => {
    expect(hit(0, 50)).toMatchObject({ ring: 'single', sector: 20, score: 20 })
    expect(hit(0, 130)).toMatchObject({ ring: 'single', sector: 20, score: 20 })
  })

  it('scores treble', () => {
    expect(hit(0, 103)).toMatchObject({ ring: 'treble', sector: 20, score: 60, label: 'T20' })
  })

  it('scores double', () => {
    expect(hit(0, 166)).toMatchObject({ ring: 'double', sector: 20, score: 40, label: 'D20' })
  })

  it('returns a miss outside the doubles', () => {
    expect(hit(0, RADII.doubleOuter + 1)).toMatchObject({ score: 0, label: 'Miss' })
    expect(hit(90, 220).score).toBe(0)
  })

  it('maps every sector at its center angle, clockwise from the top', () => {
    SECTORS.forEach((n, i) => {
      expect(hit(i * 18, 50).sector).toBe(n)
    })
  })

  it('switches sector at the 9° boundaries', () => {
    expect(hit(8.9, 50).sector).toBe(20)
    expect(hit(9.1, 50).sector).toBe(1)
    expect(hit(-8.9, 50).sector).toBe(20)
    expect(hit(-9.1, 50).sector).toBe(5)
  })

  it('uses the expected axis orientation (y grows downward)', () => {
    expect(hitTest(0, -50).sector).toBe(20) // top
    expect(hitTest(50, 0).sector).toBe(6) // right
    expect(hitTest(0, 50).sector).toBe(3) // bottom
    expect(hitTest(-50, 0).sector).toBe(11) // left
  })
})
