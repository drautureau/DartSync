import { vi } from 'vitest'
import { SECTORS } from '../darts/geometry'

export const BOARD_SIZE = 600
const PX_PER_MM = BOARD_SIZE / 450

/** Click coordinates for a point `r` mm from the center, `deg` degrees clockwise from the top. */
export function boardPixel(deg: number, r: number) {
  const a = (deg * Math.PI) / 180
  return { clientX: BOARD_SIZE / 2 + Math.sin(a) * r * PX_PER_MM, clientY: BOARD_SIZE / 2 - Math.cos(a) * r * PX_PER_MM }
}

/** Coordinates for the treble of a numbered sector. */
export const treble = (n: number) => boardPixel(SECTORS.indexOf(n as (typeof SECTORS)[number]) * 18, 103)
export const bull = () => boardPixel(0, 0)
export const outerBull = () => boardPixel(0, 10)
export const miss = () => boardPixel(0, 200)

/** jsdom has no canvas: give every canvas a recording stub and a 600px layout box. */
export function installCanvasMock() {
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (t, k: string) => (k in t ? t[k] : (t[k] = vi.fn())),
    set: (t, k: string, v) => ((t[k] = v), true),
  })
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ctx) as never
  HTMLCanvasElement.prototype.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: BOARD_SIZE, height: BOARD_SIZE, right: BOARD_SIZE, bottom: BOARD_SIZE, x: 0, y: 0 }) as DOMRect
  return ctx
}
