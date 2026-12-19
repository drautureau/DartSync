<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { drawBoard } from '../darts/drawBoard'
import { hitTest, RADII, type DartHit } from '../darts/geometry'

const props = withDefaults(defineProps<{ size?: number; highlight?: DartHit | null }>(), { size: 600, highlight: null })
const emit = defineEmits<{ (e: 'hit', hit: DartHit): void }>()

const canvas = ref<HTMLCanvasElement | null>(null)
const hover = ref<DartHit | null>(null)
const throws = ref<{ x: number; y: number }[]>([])

// Canvas pixel -> board mm (the view spans the whole board incl. numbers)
const scale = () => props.size / (RADII.board * 2)

function toBoard(e: MouseEvent) {
  const rect = canvas.value!.getBoundingClientRect()
  const k = props.size / rect.width // handles CSS scaling
  const px = (e.clientX - rect.left) * k
  const py = (e.clientY - rect.top) * k
  return { x: (px - props.size / 2) / scale(), y: (py - props.size / 2) / scale() }
}

function render() {
  const el = canvas.value
  const ctx = el?.getContext('2d')
  if (!el || !ctx) return
  const dpr = window.devicePixelRatio || 1
  el.width = props.size * dpr
  el.height = props.size * dpr
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, props.size, props.size)
  ctx.translate(props.size / 2, props.size / 2)
  ctx.scale(scale(), scale())
  const active = hover.value ?? props.highlight
  drawBoard(ctx, active && active.multiplier ? active : null)
  ctx.fillStyle = '#00bcd4'
  ctx.strokeStyle = '#000'
  ctx.lineWidth = 1.5
  for (const t of throws.value) {
    ctx.beginPath()
    ctx.arc(t.x, t.y, 4, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
}

function onMove(e: MouseEvent) {
  const p = toBoard(e)
  hover.value = hitTest(p.x, p.y)
}

function onClick(e: MouseEvent) {
  const p = toBoard(e)
  const hit = hitTest(p.x, p.y)
  throws.value = [...throws.value.slice(-2), p] // keep last 3 darts
  emit('hit', hit)
}

onMounted(render)
watch([hover, throws, () => props.size, () => props.highlight], render, { deep: true })
</script>

<template>
  <canvas
    ref="canvas"
    :style="{ width: size + 'px', maxWidth: '100%', height: 'auto', aspectRatio: '1', cursor: 'crosshair' }"
    @mousemove="onMove"
    @mouseleave="hover = null"
    @click="onClick"
  />
</template>
