import { it, expect } from 'vitest'
import { progress, nextStage, temperature } from '../src/game/firing'
it('素烧后施釉，釉烧后冷却等待开窑', () => {
  expect(progress('bisque', 2)).toBe(1)
  expect(nextStage('bisque')).toBe('glaze')
  expect(progress('kiln', 3)).toBeLessThan(1)
  expect(temperature(0)).toBe(0)
  expect(temperature(0.65)).toBe(1)
  expect(temperature(1)).toBeCloseTo(0)
  expect(progress('kiln', 5)).toBe(1)
  expect(nextStage('kiln')).toBe('reveal')
})
