<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { GAMES, type GameKind } from '../darts/games'

const props = withDefaults(defineProps<{ canStart?: boolean }>(), { canStart: true })
const emit = defineEmits<{ (e: 'start', kind: GameKind, names: string[]): void }>()

const kind = ref<GameKind>('x01')
const count = ref(1)
const names = ref(['Player 1', 'Player 2', 'Player 3', 'Player 4'])

const limits = computed(() => GAMES[kind.value])
const counts = computed(() =>
  Array.from({ length: limits.value.maxPlayers - limits.value.minPlayers + 1 }, (_, i) => limits.value.minPlayers + i),
)

watch(kind, () => {
  count.value = Math.min(Math.max(count.value, limits.value.minPlayers), limits.value.maxPlayers)
})

function start() {
  if (!props.canStart) return
  const list = names.value.slice(0, count.value).map((n, i) => n.trim() || `Player ${i + 1}`)
  emit('start', kind.value, list)
}
</script>

<template>
  <form class="setup" @submit.prevent="start">
    <label>
      Game
      <select v-model="kind">
        <option v-for="(g, k) in GAMES" :key="k" :value="k">{{ g.title }}</option>
      </select>
    </label>
    <label>
      Players
      <select v-model.number="count">
        <option v-for="c in counts" :key="c" :value="c">{{ c }}</option>
      </select>
    </label>
    <label v-for="i in count" :key="i">
      Name {{ i }}
      <input v-model="names[i - 1]" maxlength="20" />
    </label>
    <button type="submit" :disabled="!canStart">Start game</button>
  </form>
</template>

<style scoped>
.setup {
  display: grid;
  gap: 0.5rem;
}
label {
  display: grid;
  gap: 0.2rem;
}
</style>
