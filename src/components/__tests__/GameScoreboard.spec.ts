// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import GameScoreboard from '../GameScoreboard.vue'
import { newGame, throwDart } from '../../darts/games'
import { dart } from '../../darts/games/__tests__/helpers'

const mountGame = (game: ReturnType<typeof newGame>) => mount(GameScoreboard, { props: { game } })

describe('GameScoreboard', () => {
  it('shows 501 remaining scores, the current player and the dart number', () => {
    const w = mountGame(throwDart(newGame('x01', ['Ann', 'Bob']), dart('T20')))
    expect(w.text()).toContain('Ann to throw — dart 2/3')
    expect(w.text()).toContain('441')
    expect(w.text()).toContain('501')
    expect(w.find('tr.active').text()).toContain('Ann')
  })

  it('shows the bust message', () => {
    let g = newGame('x01', ['Ann', 'Bob'])
    g = { ...g, players: [{ name: 'Ann', remaining: 40, turnStart: 40 }, g.players[1]!] } as typeof g
    g = throwDart(g, dart('T20')) // 60 > 40: bust
    const w = mountGame(g)
    expect(w.text()).toMatch(/Bust! Ann is back to 40/)
    expect(w.text()).toContain('Bob to throw')
  })

  it('shows the winner and hides the turn line', () => {
    let g = newGame('x01', ['Ann'])
    g = { ...g, players: [{ name: 'Ann', remaining: 40, turnStart: 40 }] } as typeof g
    g = throwDart(g, dart('D20'))
    const w = mountGame(g)
    expect(w.text()).toContain('Ann wins!')
    expect(w.text()).not.toContain('to throw')
    expect(w.find('tr.active').exists()).toBe(false)
  })

  it('shows cricket marks as symbols and the points against each player', () => {
    let g = newGame('cricket', ['Ann', 'Bob'])
    g = throwDart(g, dart('S20')) // 1 mark
    g = throwDart(g, dart('D19')) // 2 marks
    g = throwDart(g, dart('T18')) // closed
    const w = mountGame(g)
    const text = w.text()
    expect(text).toContain('/')
    expect(text).toContain('✕')
    expect(text).toContain('⊗')
    expect(text).toContain('Bull')
    expect(text).toContain('Points against')
    expect(w.findAll('tbody tr')).toHaveLength(8) // 7 numbers + totals
  })

  it('highlights the current cricket player', () => {
    const w = mountGame(newGame('cricket', ['Ann', 'Bob']))
    expect(w.find('th.active').text()).toBe('Ann')
  })
})
