<script setup lang="ts">
import type { BoardStatus } from '../darts/boardConnection'

defineProps<{
  /** Name of the board, shown in the title and on the buttons. */
  name: string
  status: BoardStatus
  error: string | null
  supported: boolean
}>()
defineEmits<{ (e: 'connect'): void; (e: 'disconnect'): void }>()
</script>

<template>
  <section class="board-link">
    <p>{{ name }}: <strong>{{ status }}</strong></p>
    <p v-if="!supported">Web Bluetooth is not available. Use Chrome, Edge or Opera.</p>
    <button v-else-if="status !== 'connected'" :disabled="status === 'connecting'" @click="$emit('connect')">
      Connect {{ name }}
    </button>
    <button v-else @click="$emit('disconnect')">Disconnect {{ name }}</button>
    <p v-if="error" class="error">{{ error }}</p>
  </section>
</template>

<style scoped>
.error {
  color: #c8102e;
}
</style>
