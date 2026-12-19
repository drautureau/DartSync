import { RADII, SECTORS } from './geometry'

const COLORS = {
  dark: '#1a1a1a',
  light: '#f2e6c4',
  red: '#c8102e',
  green: '#0b7a3b',
  wire: '#b8b8b8',
  bg: '#111',
  text: '#fff',
}

function ring(ctx: CanvasRenderingContext2D, a0: number, a1: number, r0: number, r1: number, fill: string) {
  ctx.beginPath()
  ctx.arc(0, 0, r1, a0, a1)
  ctx.arc(0, 0, r0, a1, a0, true)
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
  ctx.strokeStyle = COLORS.wire
  ctx.lineWidth = 0.8
  ctx.stroke()
}

function disc(ctx: CanvasRenderingContext2D, r: number, fill: string) {
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.fillStyle = fill
  ctx.fill()
  ctx.strokeStyle = COLORS.wire
  ctx.stroke()
}

/** Draws the board centered at the origin of ctx, in mm units. */
export function drawBoard(ctx: CanvasRenderingContext2D, highlight?: { sector: number; ring: string } | null) {
  disc(ctx, RADII.board, COLORS.bg)

  SECTORS.forEach((n, i) => {
    // sector 0 (20) is centered at top (-90deg)
    const a0 = ((i * 18 - 9 - 90) * Math.PI) / 180
    const a1 = a0 + (18 * Math.PI) / 180
    const even = i % 2 === 0
    const base = even ? COLORS.dark : COLORS.light
    const accent = even ? COLORS.red : COLORS.green
    const on = (r: string) => highlight?.sector === n && highlight.ring === r
    const tint = (c: string, r: string) => (on(r) ? '#ffd400' : c)

    ring(ctx, a0, a1, RADII.outerBull, RADII.trebleInner, tint(base, 'single'))
    ring(ctx, a0, a1, RADII.trebleInner, RADII.trebleOuter, tint(accent, 'treble'))
    ring(ctx, a0, a1, RADII.trebleOuter, RADII.doubleInner, tint(base, 'single'))
    ring(ctx, a0, a1, RADII.doubleInner, RADII.doubleOuter, tint(accent, 'double'))

    // number
    const mid = (a0 + a1) / 2
    const rn = (RADII.doubleOuter + RADII.board) / 2
    ctx.save()
    ctx.fillStyle = COLORS.text
    ctx.font = 'bold 24px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(n), Math.cos(mid) * rn, Math.sin(mid) * rn)
    ctx.restore()
  })

  disc(ctx, RADII.outerBull, highlight?.ring === 'outerBull' ? '#ffd400' : COLORS.green)
  disc(ctx, RADII.bull, highlight?.ring === 'bull' ? '#ffd400' : COLORS.red)
}
