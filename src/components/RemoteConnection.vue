<script setup lang="ts">
import { ref } from 'vue'
import type { BoardStatus } from '../darts/boardConnection'
import type { RemoteRole } from '../darts/remote'

defineProps<{
  status: BoardStatus
  error: string | null
  /** Room code while connected (the host shows it, the guest typed it). */
  room: string | null
}>()
const role = defineModel<RemoteRole>('role', { required: true })
const server = defineModel<string>('server', { required: true })
defineEmits<{ (e: 'share'): void; (e: 'join', code: string): void; (e: 'leave'): void }>()

const code = ref('')
</script>

<template>
  <section class="remote-link">
    <fieldset>
      <legend>Remote board</legend>
      <label><input v-model="role" type="radio" value="host" /> Share the board next to me</label>
      <label><input v-model="role" type="radio" value="guest" /> Play a board shared by someone else</label>
    </fieldset>
    <label>
      Relay server
      <input v-model="server" type="text" :disabled="status === 'connected' || status === 'connecting'" />
    </label>
    <p>Relay: <strong>{{ status }}</strong></p>

    <template v-if="role === 'host'">
      <p v-if="room" class="room">Room code: <strong>{{ room }}</strong> (give it to the player)</p>
      <button v-if="status !== 'connected'" :disabled="status === 'connecting'" @click="$emit('share')">Start sharing</button>
      <button v-else @click="$emit('leave')">Stop sharing</button>
      <p class="hint">Connect the board above, then start sharing.</p>
    </template>

    <template v-else>
      <label v-if="status !== 'connected'">
        Room code
        <input v-model="code" type="text" maxlength="12" autocomplete="off" spellcheck="false" />
      </label>
      <p v-else class="room">Playing board <strong>{{ room }}</strong></p>
      <button v-if="status !== 'connected'" :disabled="status === 'connecting'" @click="$emit('join', code)">Join</button>
      <button v-else @click="$emit('leave')">Leave</button>
    </template>

    <p v-if="error" class="error">{{ error }}</p>
  </section>
</template>

<style scoped>
.remote-link label {
  display: block;
}
.error {
  color: #c8102e;
}
</style>
