// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import BoardConnection from '../BoardConnection.vue'
import type { BoardStatus } from '../../darts/boardConnection'

const mountPanel = (over: Partial<{ status: BoardStatus; error: string | null; supported: boolean }> = {}) =>
  mount(BoardConnection, { props: { name: 'Test board', status: 'idle', error: null, supported: true, ...over } })

describe('BoardConnection', () => {
  it('shows the name and status', () => {
    expect(mountPanel({ status: 'error' }).text()).toContain('Test board: error')
  })

  it('offers to connect when idle, and emits connect', async () => {
    const w = mountPanel()
    await w.find('button').trigger('click')
    expect(w.find('button').text()).toBe('Connect Test board')
    expect(w.emitted('connect')).toHaveLength(1)
  })

  it.each<BoardStatus>(['disconnected', 'error'])('offers to connect again when %s', (status) => {
    const w = mountPanel({ status })
    expect(w.find('button').text()).toBe('Connect Test board')
    expect(w.find('button').attributes('disabled')).toBeUndefined()
  })

  it('disables the button while connecting', () => {
    expect(mountPanel({ status: 'connecting' }).find('button').attributes('disabled')).toBeDefined()
  })

  it('offers to disconnect when connected, and emits disconnect', async () => {
    const w = mountPanel({ status: 'connected' })
    expect(w.find('button').text()).toBe('Disconnect Test board')
    await w.find('button').trigger('click')
    expect(w.emitted('disconnect')).toHaveLength(1)
  })

  it('shows a hint instead of a button without Web Bluetooth', () => {
    const w = mountPanel({ supported: false })
    expect(w.text()).toContain('Web Bluetooth is not available')
    expect(w.find('button').exists()).toBe(false)
  })

  it('shows the error text', () => {
    expect(mountPanel({ error: 'Pairing cancelled' }).find('.error').text()).toBe('Pairing cancelled')
  })
})
