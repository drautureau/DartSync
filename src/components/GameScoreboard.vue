<script setup lang="ts">
import { CRICKET_NUMBERS } from '../darts/games/cricket'
import { DARTS_PER_TURN } from '../darts/games/common'
import type { GameState } from '../darts/games'

withDefaults(defineProps<{ game: GameState; canPlayAgain?: boolean }>(), { canPlayAgain: true })
defineEmits<{ (e: 'play-again'): void }>()

const MARKS = ['', '/', '✕', '⊗']
const label = (n: number) => (n === 25 ? 'Bull' : String(n))
</script>

<template>
  <section class="scoreboard">
    <div v-if="game.winner !== null" class="winner" role="status">
      <h2>🏆 {{ game.players[game.winner]!.name }} wins!</h2>
      <p>🎉 {{ game.message }}</p>
      <p class="over">Game over.</p>
      <button type="button" class="play-again" :disabled="!canPlayAgain" @click="$emit('play-again')">▶ Play again</button>
    </div>
    <template v-else>
      <p class="status" aria-live="polite">
        {{ game.players[game.current]!.name }} to throw — dart {{ game.dartsInTurn + 1 }}/{{ DARTS_PER_TURN }}
      </p>
      <p v-if="game.message" class="message">{{ game.message }}</p>
    </template>

    <table v-if="game.kind === 'x01'">
      <thead>
        <tr><th>Player</th><th>Remaining</th></tr>
      </thead>
      <tbody>
        <tr v-for="(p, i) in game.players" :key="i" :class="{ active: i === game.current && game.winner === null }">
          <td>{{ p.name }}</td>
          <td class="num">{{ p.remaining }}</td>
        </tr>
      </tbody>
    </table>

    <table v-else>
      <thead>
        <tr>
          <th></th>
          <th v-for="(p, i) in game.players" :key="i" :class="{ active: i === game.current && game.winner === null }">
            {{ p.name }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="n in CRICKET_NUMBERS" :key="n">
          <th>{{ label(n) }}</th>
          <td v-for="(p, i) in game.players" :key="i" class="num">{{ MARKS[p.marks[n] ?? 0] }}</td>
        </tr>
        <tr class="total">
          <th>Points against</th>
          <td v-for="(p, i) in game.players" :key="i" class="num">{{ p.score }}</td>
        </tr>
      </tbody>
    </table>
  </section>
</template>

<style scoped>
table {
  border-collapse: collapse;
  min-width: 14rem;
}
th,
td {
  padding: 0.25rem 0.6rem;
  border-bottom: 1px solid #8884;
  text-align: left;
}
.num {
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.active {
  font-weight: bold;
  background: #ffd40033;
}
.total {
  font-weight: bold;
}
.message {
  color: #c8102e;
}
.winner {
  margin-bottom: 1rem;
  padding: 0.75rem 1rem;
  border: 2px solid #0b7a3b;
  border-radius: 0.5rem;
  background: #0b7a3b22;
}
.winner h2 {
  margin: 0 0 0.25rem;
}
.winner p {
  margin: 0.25rem 0;
}
.play-again {
  margin-top: 0.25rem;
  font-weight: bold;
}
.over {
  opacity: 0.75;
  font-size: 0.9em;
}
</style>
