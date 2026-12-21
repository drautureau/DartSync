<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import DartBoard from './components/DartBoard.vue'
import GameScoreboard from './components/GameScoreboard.vue'
import GameSetup from './components/GameSetup.vue'
import { newGame, throwDart, type GameKind, type GameState } from './darts/games'
import { canUndo, record, startHistory, undo, type History } from './darts/games/history'
import type { DartHit } from './darts/geometry'
import { useGranboard } from './darts/useGranboard'

const hits = ref<DartHit[]>([])
const lastBoardHit = ref<DartHit | null>(null)
const history = shallowRef<History<GameState> | null>(null)
const game = computed(() => history.value?.present ?? null)
const showSetup = ref(false)
const total = computed(() => hits.value.reduce((s, h) => s + h.score, 0))

function onHit(hit: DartHit) {
  if (history.value) {
    if (history.value.present.winner !== null) return // game over: ignore further darts
    history.value = record(history.value, throwDart(history.value.present, hit))
  }
  hits.value.unshift(hit)
}

const undoable = computed(() => (history.value ? canUndo(history.value) : hits.value.length > 0))

/** Take back the last dart: restores the game state and removes it from the throw list. */
function undoLast() {
  if (!undoable.value) return
  if (history.value) history.value = undo(history.value)
  hits.value.shift()
  lastBoardHit.value = null
}

function onBoardHit(hit: DartHit) {
  lastBoardHit.value = hit
  onHit(hit)
}

function start(kind: GameKind, names: string[]) {
  history.value = startHistory(newGame(kind, names))
  hits.value = []
  showSetup.value = false
}

function quit() {
  history.value = null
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
          <GameScoreboard :game="game" @play-again="start(game.kind, game.players.map((p) => p.name))" />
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
      <button :disabled="!undoable" @click="undoLast">↶ Undo last dart</button>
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
