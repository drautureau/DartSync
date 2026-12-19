export const SECTORS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5] as const

/** Ring radii in mm (standard dartboard). */
export const RADII = {
  bull: 6.35,
  outerBull: 15.9,
  trebleInner: 99,
  trebleOuter: 107,
  doubleInner: 162,
  doubleOuter: 170,
  board: 225, // includes number ring
} as const

export type Ring = 'bull' | 'outerBull' | 'single' | 'treble' | 'double'

export interface DartHit {
  ring: Ring
  /** Sector number 1-20, or 25 for bulls */
  sector: number
  multiplier: 0 | 1 | 2 | 3
  score: number
  label: string
}

const MISS: DartHit = { ring: 'single', sector: 0, multiplier: 0, score: 0, label: 'Miss' }

/** x,y in mm relative to board center (y grows downward). */
export function hitTest(x: number, y: number): DartHit {
  const r = Math.hypot(x, y)
  if (r <= RADII.bull) return { ring: 'bull', sector: 25, multiplier: 2, score: 50, label: 'Bullseye' }
  if (r <= RADII.outerBull) return { ring: 'outerBull', sector: 25, multiplier: 1, score: 25, label: '25' }
  if (r > RADII.doubleOuter) return MISS

  // angle clockwise from top, shifted by half a sector so 20 is centered on top
  const deg = ((Math.atan2(x, -y) * 180) / Math.PI + 360 + 9) % 360
  const sector = SECTORS[Math.floor(deg / 18)]!

  if (r >= RADII.doubleInner) return { ring: 'double', sector, multiplier: 2, score: sector * 2, label: `D${sector}` }
  if (r >= RADII.trebleInner && r <= RADII.trebleOuter)
    return { ring: 'treble', sector, multiplier: 3, score: sector * 3, label: `T${sector}` }
  return { ring: 'single', sector, multiplier: 1, score: sector, label: `${sector}` }
}
