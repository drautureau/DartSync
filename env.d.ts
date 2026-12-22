/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** WebSocket address of the relay used for remote boards, e.g. wss://relay.example.com */
  readonly VITE_RELAY_URL?: string
}
