import type { DartHit } from '../../geometry'

/** S5, D16, T20, OB (outer bull, 25), BULL (50), M (miss). */
export function dart(code: string): DartHit {
  if (code === 'M') return { ring: 'single', sector: 0, multiplier: 0, score: 0, label: 'Miss' }
  if (code === 'OB') return { ring: 'outerBull', sector: 25, multiplier: 1, score: 25, label: '25' }
  if (code === 'BULL') return { ring: 'bull', sector: 25, multiplier: 2, score: 50, label: 'Bullseye' }
  const m = /^([SDT])(\d+)$/.exec(code)
  if (!m) throw new Error(`bad dart ${code}`)
  const mult = { S: 1, D: 2, T: 3 }[m[1] as 'S' | 'D' | 'T'] as 1 | 2 | 3
  const n = Number(m[2])
  const ring = { 1: 'single', 2: 'double', 3: 'treble' }[mult] as DartHit['ring']
  return { ring, sector: n, multiplier: mult, score: n * mult, label: code }
}

export const throwAll = <S>(state: S, codes: string[], fn: (s: S, h: DartHit) => S): S =>
  codes.reduce((s, c) => fn(s, dart(c)), state)
