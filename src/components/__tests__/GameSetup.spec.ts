// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import GameSetup from '../GameSetup.vue'

describe('GameSetup', () => {
  it('starts 501 with one default player', async () => {
    const w = mount(GameSetup)
    await w.find('form').trigger('submit')
    expect(w.emitted('start')![0]).toEqual(['x01', ['Player 1']])
  })

  it('disables Start game and starts nothing when canStart is false', async () => {
    const w = mount(GameSetup, { props: { canStart: false } })
    expect(w.find('button[type="submit"]').attributes('disabled')).toBeDefined()
    await w.find('form').trigger('submit')
    expect(w.emitted('start')).toBeUndefined()
  })

  it('enables Start game by default', () => {
    expect(mount(GameSetup).find('button[type="submit"]').attributes('disabled')).toBeUndefined()
  })

  it('offers only 1-2 players for 501 and 1-4 for cricket', async () => {
    const w = mount(GameSetup)
    const players = () => w.findAll('select')[1]!.findAll('option').map((o) => o.text())
    expect(players()).toEqual(['1', '2'])
    await w.findAll('select')[0]!.setValue('cricket')
    expect(players()).toEqual(['1', '2', '3', '4'])
  })

  it('shows one name field per player and emits the names', async () => {
    const w = mount(GameSetup)
    await w.findAll('select')[0]!.setValue('cricket')
    await w.findAll('select')[1]!.setValue(3)
    const inputs = w.findAll('input')
    expect(inputs).toHaveLength(3)
    await inputs[0]!.setValue('Ann')
    await inputs[2]!.setValue('  Cy  ')
    await w.find('form').trigger('submit')
    expect(w.emitted('start')![0]).toEqual(['cricket', ['Ann', 'Player 2', 'Cy']])
  })

  it('falls back to a default name when a name is blank', async () => {
    const w = mount(GameSetup)
    await w.find('input').setValue('   ')
    await w.find('form').trigger('submit')
    expect(w.emitted('start')![0]![1]).toEqual(['Player 1'])
  })

  it('reduces the player count when switching from cricket to 501', async () => {
    const w = mount(GameSetup)
    await w.findAll('select')[0]!.setValue('cricket')
    await w.findAll('select')[1]!.setValue(4)
    await w.findAll('select')[0]!.setValue('x01')
    expect(w.findAll('input')).toHaveLength(2)
  })
})
