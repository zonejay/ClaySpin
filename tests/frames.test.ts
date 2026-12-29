import { expect, it } from 'vitest'
import { summarize } from '../src/trial/frames'

it('忽略空数据和不足三秒的短划', () => {
  expect(summarize([])).toBeUndefined()
  expect(summarize([300])).toBeUndefined()
  expect(summarize([200, 1200, 2500, 3199])).toBeUndefined()
})

it('按真实间隔计算，30 秒稳定拖动不多算首帧或限制高刷', () => {
  for (const hz of [30, 60, 90, 120]) {
    const times = Array.from({ length: 30 * hz + 1 }, (_, i) => 805 + (i * 1000) / hz)
    const data = summarize(times)!
    expect(data.count).toBe(30 * hz)
    expect(data.fps).toBe(hz)
    expect(data.p95).toBeCloseTo(1000 / hz)
    expect(data.long).toBe(hz === 30 ? 900 : 0)
    expect(data.rates).toEqual(Array(6).fill(hz.toFixed(1)))
  }
})

it('保留跨段卡顿和慢帧，未满五秒的尾段仍计入总帧率', () => {
  const times = [0]
  for (let i = 1; i <= 520; i++) if (i < 250 || i > 259) times.push(i * 20)
  const data = summarize(times)!
  expect(data.long).toBe(1)
  expect(data.longest).toBe(220)
  expect(data.p95).toBe(20)
  expect(data.fps).toBeCloseTo(510 / 10.4)
  expect(data.rates).toEqual(['49.8', '48.2'])
})
