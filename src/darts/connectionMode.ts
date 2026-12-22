export type ConnectionMode = 'local' | 'remote'

/** Pages served from this machine talk to a board next to them; pages served from anywhere else use a remote board. */
export function connectionModeFor(hostname: string): ConnectionMode {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  const isLocal = host === 'localhost' || host.endsWith('.localhost') || host === '127.0.0.1' || host === '::1'
  return isLocal ? 'local' : 'remote'
}
