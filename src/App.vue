<script setup lang="ts">
import { computed, ref } from 'vue'
import DartBoard from './components/DartBoard.vue'
import type { DartHit } from './darts/geometry'

const hits = ref<DartHit[]>([])
const total = computed(() => hits.value.reduce((s, h) => s + h.score, 0))
</script>

<template>
  <main class="game">
    <DartBoard @hit="hits.unshift($event)" />
    <aside>
      <h2>Score: {{ total }}</h2>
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
ol {
  padding-left: 1.2rem;
  max-height: 30rem;
  overflow: auto;
}
</style>
