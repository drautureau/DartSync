<script setup lang="ts">
import { CRICKET_NUMBERS } from '../darts/games/cricket'
import { DARTS_PER_TURN } from '../darts/games/x01'
import type { GameState } from '../darts/games'

defineProps<{ game: GameState }>()

const MARKS = ['', '/', '✕', '⊗']
const label = (n: number) => (n === 25 ? 'Bull' : String(n))
</script>

<template>
  <section class="scoreboard">
    <p class="status" aria-live="polite">
      <template v-if="game.winner !== null">🏆 {{ game.players[game.winner]!.name }} wins!</template>
      <template v-else>
        {{ game.players[game.current]!.name }} to throw — dart {{ game.dartsInTurn + 1 }}/{{ DARTS_PER_TURN }}
      </template>
    </p>
    <p v-if="game.message && game.winner === null" class="message">{{ game.message }}</p>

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
</style>
