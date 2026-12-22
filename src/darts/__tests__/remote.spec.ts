import { describe, expect, it } from 'vitest'
import {
  encodeMessage, isRoomCode, normalizeRoomCode, newRoomCode, parseMessage, relayAddress, type BoardMessage,
} from '../remote'

const hit = { ring: 'treble', sector: 20, multiplier: 3, score: 60, label: 'T20' } as const

describe('room codes', () => {
  it('generates 8 characters that pass the check', () => {
    for (let i = 0; i < 50; i++) expect(isRoomCode(newRoomCode())).toBe(true)
  })

  it('uses the random source, one character per number', () => {
    expect(newRoomCode((n) => new Uint32Array(n))).toBe('AAAAAAAA')
    expect(newRoomCode((n) => new Uint32Array(n).fill(31))).toBe('99999999'.replace(/9/g, '9'))
  })

  it.each(['', 'ABC', 'ABCDEFGH1', 'abcdefgh', 'ABCDEFG0', 'ABCDEFGO', 'ABCD EFG', 'ABCDEFG!'])('rejects %j', (code) => {
    expect(isRoomCode(code)).toBe(false)
  })

  it('normalizes what people type', () => {
    expect(normalizeRoomCode(' abcd efgh ')).toBe('ABCDEFGH')
    expect(isRoomCode(normalizeRoomCode('abcd 2345'))).toBe(true)
  })
})

describe('relayAddress', () => {
  it('adds room and role to the server address', () => {
    expect(relayAddress('wss://relay.example.com', 'ABCDEFGH', 'host')).toBe('wss://relay.example.com/?room=ABCDEFGH&role=host')
  })
  it('keeps the path and other parameters', () => {
    expect(relayAddress('ws://localhost:8787/dart?x=1', 'ABCDEFGH', 'guest')).toBe(
      'ws://localhost:8787/dart?x=1&room=ABCDEFGH&role=guest',
    )
  })
  it('refuses an address that is not a URL', () => {
    expect(() => relayAddress('not a url', 'ABCDEFGH', 'host')).toThrow()
  })
})

describe('messages', () => {
  it.each<BoardMessage>([{ kind: 'dart', hit }, { kind: 'next-player' }])('round-trips %j', (m) => {
    expect(parseMessage(encodeMessage(m))).toEqual(m)
  })

  it('keeps only the known fields of a hit', () => {
    const parsed = parseMessage(JSON.stringify({ kind: 'dart', hit: { ...hit, extra: '<script>' }, more: 1 }))
    expect(parsed).toEqual({ kind: 'dart', hit })
  })

  it('accepts a bull and a miss', () => {
    expect(parseMessage(JSON.stringify({ kind: 'dart', hit: { ring: 'bull', sector: 25, multiplier: 2, score: 50, label: 'Bull' } }))).not.toBeNull()
    expect(parseMessage(JSON.stringify({ kind: 'dart', hit: { ring: 'single', sector: 0, multiplier: 0, score: 0, label: 'Miss' } }))).not.toBeNull()
  })

  it.each([
    ['not json', 'nope'],
    ['null', 'null'],
    ['a number', '5'],
    ['an unknown kind', '{"kind":"reset"}'],
    ['a dart without a hit', '{"kind":"dart"}'],
    ['a hit that is null', '{"kind":"dart","hit":null}'],
    ['a hit that is a string', '{"kind":"dart","hit":"T20"}'],
    ['an unknown ring', JSON.stringify({ kind: 'dart', hit: { ...hit, ring: 'lava' } })],
    ['a fractional sector', JSON.stringify({ kind: 'dart', hit: { ...hit, sector: 1.5 } })],
    ['a sector out of range', JSON.stringify({ kind: 'dart', hit: { ...hit, sector: 26 } })],
    ['a multiplier out of range', JSON.stringify({ kind: 'dart', hit: { ...hit, multiplier: 4 } })],
    ['a score out of range', JSON.stringify({ kind: 'dart', hit: { ...hit, score: 61 } })],
    ['a negative score', JSON.stringify({ kind: 'dart', hit: { ...hit, score: -1 } })],
    ['a label that is not text', JSON.stringify({ kind: 'dart', hit: { ...hit, label: 5 } })],
    ['a very long label', JSON.stringify({ kind: 'dart', hit: { ...hit, label: 'x'.repeat(50) } })],
  ])('drops %s', (_name, text) => {
    expect(parseMessage(text)).toBeNull()
  })
})
