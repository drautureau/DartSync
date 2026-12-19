import type { Hit } from 'granboard'
import type { DartHit, Ring } from './geometry'

const RINGS: Partial<Record<Hit['ring'], Ring>> = {
  inner: 'single',
  outer: 'single',
  triple: 'treble',
  double: 'double',
  bull: 'outerBull',
  double_bull: 'bull',
}

function labelFor(ring: Ring, number: number): string {
  if (ring === 'bull') return 'Bullseye'
  if (ring === 'outerBull') return '25'
  if (ring === 'treble') return `T${number}`
  if (ring === 'double') return `D${number}`
  return `${number}`
}

/** Convert a Granboard hit into the app's DartHit. Returns null for the reset button. */
export function toDartHit(hit: Pick<Hit, 'ring' | 'number' | 'multiplier' | 'score'>): DartHit | null {
  if (hit.ring === 'button') return null
  const ring = RINGS[hit.ring]
  if (!ring || hit.number === null) return { ring: 'single', sector: 0, multiplier: 0, score: 0, label: 'Miss' }
  return {
    ring,
    sector: hit.number,
    multiplier: hit.multiplier as DartHit['multiplier'],
    score: hit.score,
    label: labelFor(ring, hit.number),
  }
}
