// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import RemoteConnection from '../RemoteConnection.vue'
import type { BoardStatus } from '../../darts/boardConnection'
import type { RemoteRole } from '../../darts/remote'

const mountPanel = (over: Partial<{ status: BoardStatus; error: string | null; room: string | null; role: RemoteRole }> = {}) =>
  mount(RemoteConnection, { props: { status: 'idle', error: null, room: null, role: 'host', server: 'ws://relay', ...over } })
const buttons = (w: ReturnType<typeof mountPanel>) => w.findAll('button').map((b) => b.text())

describe('RemoteConnection as host', () => {
  it('offers to start sharing, and emits share', async () => {
    const w = mountPanel()
    expect(buttons(w)).toEqual(['Start sharing'])
    await w.find('button').trigger('click')
    expect(w.emitted('share')).toHaveLength(1)
  })

  it('shows the room code and offers to stop while sharing', async () => {
    const w = mountPanel({ status: 'connected', room: 'ABCDEFGH' })
    expect(w.find('.room').text()).toContain('ABCDEFGH')
    expect(buttons(w)).toEqual(['Stop sharing'])
    await w.find('button').trigger('click')
    expect(w.emitted('leave')).toHaveLength(1)
  })

  it('disables the button and the server field while connecting', () => {
    const w = mountPanel({ status: 'connecting' })
    expect(w.find('button').attributes('disabled')).toBeDefined()
    expect(w.find('input[type="text"]').attributes('disabled')).toBeDefined()
  })
})

describe('RemoteConnection as guest', () => {
  it('joins with the typed code', async () => {
    const w = mountPanel({ role: 'guest' })
    await w.find('input[maxlength]').setValue('abcd2345')
    await w.find('button').trigger('click')
    expect(w.emitted('join')).toEqual([['abcd2345']])
  })

  it('shows the board being played and offers to leave', async () => {
    const w = mountPanel({ role: 'guest', status: 'connected', room: 'ABCDEFGH' })
    expect(w.find('input[maxlength]').exists()).toBe(false)
    expect(w.find('.room').text()).toContain('ABCDEFGH')
    await w.find('button').trigger('click')
    expect(w.emitted('leave')).toHaveLength(1)
  })

  it('disables Join while connecting', () => {
    expect(mountPanel({ role: 'guest', status: 'connecting' }).find('button').attributes('disabled')).toBeDefined()
  })
})

describe('RemoteConnection common', () => {
  it('shows status and errors', () => {
    const w = mountPanel({ status: 'error', error: 'room is full' })
    expect(w.text()).toContain('Relay: error')
    expect(w.find('.error').text()).toBe('room is full')
  })

  it('asks the parent to change the role and the server', async () => {
    const w = mountPanel()
    await w.findAll('input[type="radio"]')[1]!.setValue()
    await w.find('input[type="text"]').setValue('wss://other')
    expect(w.emitted('update:role')).toEqual([['guest']])
    expect(w.emitted('update:server')).toEqual([['wss://other']])
  })
})
