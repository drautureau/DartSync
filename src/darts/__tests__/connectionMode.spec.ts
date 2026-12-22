import { describe, expect, it } from 'vitest'
import { connectionModeFor } from '../connectionMode'

describe('connectionModeFor', () => {
  it.each(['localhost', 'LOCALHOST', 'app.localhost', '127.0.0.1', '::1', '[::1]'])('%s is local', (host) => {
    expect(connectionModeFor(host)).toBe('local')
  })

  it.each(['drautureau.github.io', 'darts.example.com', '192.168.1.20', 'notlocalhost', 'localhost.example.com', ''])(
    '%s is remote',
    (host) => {
      expect(connectionModeFor(host)).toBe('remote')
    },
  )
})
