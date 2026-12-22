import { startRelay } from './relay.ts'

const port = Number(process.env.PORT ?? 8787)
const allowedOrigins = (process.env.RELAY_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean)

await startRelay({ port, allowedOrigins })
console.log(`DartSync relay listening on port ${port}` + (allowedOrigins.length ? ` for ${allowedOrigins.join(', ')}` : ' (any origin)'))
