import { expect, it } from 'vitest'
import { lump, MIN_WALL, N, press, shape } from '../src/model/clay'
import { carve, sponge } from '../src/model/trim'

it('海绵覆盖整条划过的路径且不抹去刻纹', () => {
  const start = carve(press(lump(), 1), 0.5, 1)
  start.radius[N / 2] += 0.12
  const result = sponge(start, 0.25, 0.8)
  expect(result.polish[0]).toBe(0)
  expect(result.polish[N / 2]).toBeGreaterThan(0.5)
  expect(result.radius[N / 2]).toBeLessThan(start.radius[N / 2])
  expect(result.grooves).toEqual(start.grooves)
  expect(result.radius[0]).toBe(start.radius[0])
})

it('刻刀深度随时间增加，提拉后仍有安全壁厚', () => {
  const start = press(lump(), 1)
  const light = carve(start, 0.5, 0.1)
  const deep = carve(start, 0.5, 5)
  expect(deep.grooves[N / 2]).toBeGreaterThan(light.grooves[N / 2])
  const pulled = shape(deep, { at: 0.6, radial: 0.4, vertical: 16 }).clay
  for (let i = 0; i <= N; i++)
    expect(pulled.wall[i] - pulled.grooves[i]).toBeGreaterThanOrEqual(MIN_WALL - 1e-8)
})
