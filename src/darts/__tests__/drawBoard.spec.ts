import { describe, expect, it, vi } from 'vitest'
import { drawBoard } from '../drawBoard'

function makeCtx() {
  const fills: string[] = []
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (t, k: string) => (k in t ? t[k] : (t[k] = vi.fn())),
    set: (t, k: string, v) => {
      if (k === 'fillStyle') fills.push(v as string)
      t[k] = v
      return true
    },
  })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, fills }
}

const YELLOW = '#ffd400'

describe('drawBoard', () => {
  it('draws the board with no highlight', () => {
    const { ctx, fills } = makeCtx()
    drawBoard(ctx)
    expect(fills).not.toContain(YELLOW)
    expect((ctx.fillText as ReturnType<typeof vi.fn>)).toHaveBeenCalledTimes(20)
  })

  // a sector's single ring is two areas (inside and outside the treble)
  it.each([
    ['single', 2],
    ['treble', 1],
    ['double', 1],
  ])('highlights the %s ring of a sector', (ring, areas) => {
    const { ctx, fills } = makeCtx()
    drawBoard(ctx, { sector: 20, ring })
    expect(fills.filter((f) => f === YELLOW)).toHaveLength(areas)
  })

  it('highlights the outer bull', () => {
    const { ctx, fills } = makeCtx()
    drawBoard(ctx, { sector: 25, ring: 'outerBull' })
    expect(fills).toContain(YELLOW)
  })

  it('highlights the bullseye', () => {
    const { ctx, fills } = makeCtx()
    drawBoard(ctx, { sector: 25, ring: 'bull' })
    expect(fills).toContain(YELLOW)
  })
})
