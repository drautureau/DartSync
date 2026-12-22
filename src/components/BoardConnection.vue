<script setup lang="ts">
import type { BoardStatus } from '../darts/boardConnection'

defineProps<{
  status: BoardStatus
  /** The board that is connected, when there is one. */
  boardName: string | null
  error: string | null
  supported: boolean
}>()
defineEmits<{ (e: 'connect'): void; (e: 'disconnect'): void }>()
</script>

<template>
  <section class="board-link">
    <p>
      Board: <strong>{{ status }}</strong><template v-if="boardName"> ({{ boardName }})</template>
    </p>
    <p v-if="!supported">Web Bluetooth is not available. Use Chrome, Edge or Opera.</p>
    <button v-else-if="status !== 'connected'" :disabled="status === 'connecting'" @click="$emit('connect')">
      Connect board
    </button>
    <button v-else @click="$emit('disconnect')">Disconnect {{ boardName }}</button>
    <p v-if="error" class="error">{{ error }}</p>
  </section>
</template>

<style scoped>
.error {
  color: #c8102e;
}
</style>
