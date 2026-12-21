<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import DartBoard from './components/DartBoard.vue'
import BoardConnection from './components/BoardConnection.vue'
import GameScoreboard from './components/GameScoreboard.vue'
import GameSetup from './components/GameSetup.vue'
import { newGame, skipTurn, throwDart, type GameKind, type GameState } from './darts/games'
import { canUndo, record, startHistory, undo, type History } from './darts/games/history'
import type { DartHit } from './darts/geometry'
import { BOARD_REQUIRED_MESSAGE, canStartGame } from './darts/boardRequirement'
import { useCanaveral } from './darts/useCanaveral'
import { useGranboard } from './darts/useGranboard'

const hits = ref<DartHit[]>([])
const lastBoardHit = ref<DartHit | null>(null)
const history = shallowRef<History<GameState> | null>(null)
const game = computed(() => history.value?.present ?? null)
/** What each undoable step was, so undo knows whether a dart has to leave the throw list. */
const steps = ref<('dart' | 'skip')[]>([])
const showSetup = ref(false)
const total = computed(() => hits.value.reduce((s, h) => s + h.score, 0))

function onHit(hit: DartHit) {
  if (history.value) {
    if (history.value.present.winner !== null) return // game over: ignore further darts
    history.value = record(history.value, throwDart(history.value.present, hit))
    steps.value.push('dart')
  }
  hits.value.unshift(hit)
}

const undoable = computed(() => (history.value ? canUndo(history.value) : hits.value.length > 0))

const canSkip = computed(() => game.value !== null && game.value.winner === null)

/** The player gives the rest of their turn away (darts that missed the board). */
function nextPlayer() {
  if (!history.value || !canSkip.value) return
  history.value = record(history.value, skipTurn(history.value.present))
  steps.value.push('skip')
}

/** Take back the last step: restores the game state and, for a dart, removes it from the throw list. */
function undoLast() {
  if (history.value) history.value = undo(history.value)
  if (!history.value || steps.value.pop() === 'dart') hits.value.shift()
  lastBoardHit.value = null
}

function onBoardHit(hit: DartHit) {
  lastBoardHit.value = hit
  onHit(hit)
}

function start(kind: GameKind, names: string[]) {
  if (!canStart.value) return
  history.value = startHistory(newGame(kind, names))
  hits.value = []
  steps.value = []
  showSetup.value = false
}

function quit() {
  history.value = null
  hits.value = []
  steps.value = []
}

const granboard = useGranboard(onBoardHit)
const canaveral = useCanaveral({ onHit: onBoardHit, onNextPlayer: nextPlayer })

/** A game needs a connected board. `npm run dev` (and only it) lets games start with or without one. */
const developmentBypass = import.meta.env.DEV
const canStart = computed(() => canStartGame([granboard.status.value, canaveral.status.value], developmentBypass))
</script>

<template>
  <main class="game">
    <DartBoard :highlight="lastBoardHit" @hit="onHit" />
    <aside>
      <section class="games">
        <template v-if="game">
          <GameScoreboard
            :game="game"
            :can-play-again="canStart"
            @play-again="start(game.kind, game.players.map((p) => p.name))"
          />
          <button v-if="canSkip" @click="nextPlayer">⏭ Next player</button>
          <button :disabled="!canStart" @click="start(game.kind, game.players.map((p) => p.name))">Restart</button>
          <button @click="quit">Quit game</button>
        </template>
        <template v-else>
          <GameSetup v-if="showSetup" :can-start="canStart" @start="start" />
          <button v-else :disabled="!canStart" @click="showSetup = true">New game</button>
          <h2>Free play: {{ total }}</h2>
        </template>
        <p v-if="!canStart" class="hint" role="status">{{ BOARD_REQUIRED_MESSAGE }}</p>
        <p v-if="developmentBypass" class="dev-note">Development mode: games can start without a board.</p>
      </section>
      <BoardConnection
        name="Granboard"
        :status="granboard.status.value"
        :error="granboard.error.value"
        :supported="granboard.supported"
        @connect="granboard.connect"
        @disconnect="granboard.disconnect"
      />
      <BoardConnection
        name="Canaveral ED 900"
        :status="canaveral.status.value"
        :error="canaveral.error.value"
        :supported="canaveral.supported"
        @connect="canaveral.connect"
        @disconnect="canaveral.disconnect"
      />
      <button :disabled="!undoable" @click="undoLast">↶ Undo</button>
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
ol {
  padding-left: 1.2rem;
  max-height: 20rem;
  overflow: auto;
}
button {
  margin-right: 0.5rem;
}
.hint {
  color: #c8102e;
}
.dev-note {
  font-size: 0.85em;
  opacity: 0.75;
}
</style>
