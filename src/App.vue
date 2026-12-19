<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import DartBoard from './components/DartBoard.vue'
import GameScoreboard from './components/GameScoreboard.vue'
import GameSetup from './components/GameSetup.vue'
import { newGame, throwDart, type GameKind, type GameState } from './darts/games'
import type { DartHit } from './darts/geometry'
import { useGranboard } from './darts/useGranboard'

const hits = ref<DartHit[]>([])
const lastBoardHit = ref<DartHit | null>(null)
const game = shallowRef<GameState | null>(null)
const showSetup = ref(false)
const total = computed(() => hits.value.reduce((s, h) => s + h.score, 0))

function onHit(hit: DartHit) {
  hits.value.unshift(hit)
  if (game.value) game.value = throwDart(game.value, hit)
}

function onBoardHit(hit: DartHit) {
  lastBoardHit.value = hit
  onHit(hit)
}

function start(kind: GameKind, names: string[]) {
  game.value = newGame(kind, names)
  hits.value = []
  showSetup.value = false
}

function quit() {
  game.value = null
  hits.value = []
}

const { status, error, supported, connect, disconnect } = useGranboard(onBoardHit)
</script>

<template>
  <main class="game">
    <DartBoard :highlight="lastBoardHit" @hit="onHit" />
    <aside>
      <section class="games">
        <template v-if="game">
          <GameScoreboard :game="game" />
          <button @click="start(game.kind, game.players.map((p) => p.name))">Restart</button>
          <button @click="quit">Quit game</button>
        </template>
        <template v-else>
          <GameSetup v-if="showSetup" @start="start" />
          <button v-else @click="showSetup = true">New game</button>
          <h2>Free play: {{ total }}</h2>
        </template>
      </section>
      <section class="board-link">
        <p>Granboard: <strong>{{ status }}</strong></p>
        <p v-if="!supported">Web Bluetooth is not available. Use Chrome, Edge or Opera.</p>
        <button v-else-if="status !== 'connected'" :disabled="status === 'connecting'" @click="connect">
          Connect Granboard
        </button>
        <button v-else @click="disconnect">Disconnect</button>
        <p v-if="error" class="error">{{ error }}</p>
      </section>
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
  min-width: 14rem;
}
.error {
  color: #c8102e;
}
ol {
  padding-left: 1.2rem;
  max-height: 20rem;
  overflow: auto;
}
button {
  margin-right: 0.5rem;
}
</style>
