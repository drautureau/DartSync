// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import DartBoard from '../DartBoard.vue'
import type { DartHit } from '../../darts/geometry'

const SIZE = 600
const PX_PER_MM = SIZE / 450 // board diameter is 450 mm

/** Pixel position for a point `r` mm from center, `deg` degrees clockwise from top. */
const pixel = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180
  return { clientX: SIZE / 2 + Math.sin(a) * r * PX_PER_MM, clientY: SIZE / 2 - Math.cos(a) * r * PX_PER_MM }
}

const makeCtx = () =>
  new Proxy({ arc: vi.fn(), fillText: vi.fn() } as Record<string, unknown>, {
    get: (t, k: string) => (k in t ? t[k] : (t[k] = vi.fn())),
    set: (t, k: string, v) => ((t[k] = v), true),
  })

let ctx: ReturnType<typeof makeCtx>

beforeEach(() => {
  ctx = makeCtx()
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ctx) as never
  HTMLCanvasElement.prototype.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: SIZE, height: SIZE, right: SIZE, bottom: SIZE, x: 0, y: 0 }) as DOMRect
})

const mountBoard = () => mount(DartBoard, { props: { size: SIZE } })

describe('DartBoard', () => {
  it('renders a canvas and draws the board on mount', () => {
    const w = mountBoard()
    expect(w.find('canvas').exists()).toBe(true)
    expect((ctx.arc as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(0)
    expect((ctx.fillText as ReturnType<typeof vi.fn>)).toHaveBeenCalledTimes(20)
  })

  it('emits a bullseye hit when clicking the center', async () => {
    const w = mountBoard()
    await w.find('canvas').trigger('click', pixel(0, 0))
    const [hit] = w.emitted('hit')![0] as [DartHit]
    expect(hit).toMatchObject({ ring: 'bull', score: 50 })
  })

  it('emits T20 when clicking the top treble ring', async () => {
    const w = mountBoard()
    await w.find('canvas').trigger('click', pixel(0, 103))
    expect((w.emitted('hit')![0] as [DartHit])[0]).toMatchObject({ label: 'T20', score: 60 })
  })

  it('emits D6 on the right-hand double ring', async () => {
    const w = mountBoard()
    await w.find('canvas').trigger('click', pixel(90, 166))
    expect((w.emitted('hit')![0] as [DartHit])[0]).toMatchObject({ label: 'D6', score: 12 })
  })

  it('emits a miss outside the board scoring area', async () => {
    const w = mountBoard()
    await w.find('canvas').trigger('click', pixel(0, 200))
    expect((w.emitted('hit')![0] as [DartHit])[0]).toMatchObject({ label: 'Miss', score: 0 })
  })

  it('emits one event per click', async () => {
    const w = mountBoard()
    const c = w.find('canvas')
    for (let i = 0; i < 4; i++) await c.trigger('click', pixel(0, 50))
    expect(w.emitted('hit')).toHaveLength(4)
  })

  it('redraws on hover and on mouseleave', async () => {
    const w = mountBoard()
    const c = w.find('canvas')
    const calls = () => (ctx.clearRect as ReturnType<typeof vi.fn>).mock.calls.length
    const before = calls()
    await c.trigger('mousemove', pixel(0, 103))
    expect(calls()).toBeGreaterThan(before)
    const afterMove = calls()
    await c.trigger('mouseleave')
    expect(calls()).toBeGreaterThan(afterMove)
  })

  it('accounts for CSS scaling of the canvas', async () => {
    HTMLCanvasElement.prototype.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: SIZE / 2, height: SIZE / 2 }) as DOMRect
    const w = mountBoard()
    const p = pixel(0, 103)
    await w.find('canvas').trigger('click', { clientX: p.clientX / 2, clientY: p.clientY / 2 })
    expect((w.emitted('hit')![0] as [DartHit])[0].label).toBe('T20')
  })
})
