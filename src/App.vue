<script setup lang="ts">
import { computed, ref } from 'vue'
import DartBoard from './components/DartBoard.vue'
import type { DartHit } from './darts/geometry'
import { useGranboard } from './darts/useGranboard'

const hits = ref<DartHit[]>([])
const lastBoardHit = ref<DartHit | null>(null)
const total = computed(() => hits.value.reduce((s, h) => s + h.score, 0))

function onBoardHit(hit: DartHit) {
  lastBoardHit.value = hit
  hits.value.unshift(hit)
}

const { status, error, supported, connect, disconnect } = useGranboard(onBoardHit)
</script>

<template>
  <main class="game">
    <DartBoard :highlight="lastBoardHit" @hit="hits.unshift($event)" />
    <aside>
      <h2>Score: {{ total }}</h2>
      <section class="board-link">
        <p>Granboard: <strong>{{ status }}</strong></p>
        <p v-if="!supported">Web Bluetooth is not available. Use Chrome, Edge or Opera.</p>
        <button v-else-if="status !== 'connected'" :disabled="status === 'connecting'" @click="connect">
          Connect Granboard
        </button>
        <button v-else @click="disconnect">Disconnect</button>
        <p v-if="error" class="error">{{ error }}</p>
      </section>
      <button @click="hits = []">Reset</button>
      <ol>
        <li v-for="(h, i) in hits" :key="hits.length - i">{{ h.label }} — {{ h.score }}</li>
      </ol>
    </aside>
  </main>
</template>

<style scoped>
.game {
  display: flex;
  gap: 2rem;
  flex-wrap: wrap;
  align-items: flex-start;
}
aside {
  min-width: 10rem;
}
.error {
  color: #c8102e;
}
ol {
  padding-left: 1.2rem;
  max-height: 30rem;
  overflow: auto;
}
</style>
