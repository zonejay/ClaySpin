import { expect, it } from 'vitest'
import { MotionQuality } from '../src/studio/quality'

it('偶发的卡顿与正常的 30/60 Hz 不触发降档，连续过载才减少绘制量', () => {
  const q = new MotionQuality()
  for (const rate of [60, 30]) {
    q.sample(0.3)
    for (let i = 0; i < 120; i++) q.sample(1 / rate)
    expect(q.reduced).toBe(false)
  }
  for (let i = 0; i < 16; i++) q.sample(i % 2 ? 1 / 15 : 1 / 30)
  expect(q.reduced).toBe(true)
  for (let i = 0; i < 60; i++) q.sample(1 / 60)
  q.sample(0.07)
  expect(q.reduced).toBe(true)
  for (let i = 0; i < 120; i++) q.sample(1 / 60)
  expect(q.reduced).toBe(false)
})

it('小屏保持清晰，桌面限制像素总量，窗口变化后重新采样', () => {
  const q = new MotionQuality()
  for (let i = 0; i < 20; i++) q.sample(0.06)
  expect(q.reduced).toBe(true)
  expect(q.ratio(1.6, 390, 844)).toBeGreaterThanOrEqual(1)
  expect(q.ratio(1.8, 844, 390)).toBe(q.ratio(1.6, 390, 844))
  expect(q.ratio(1, 320, 568)).toBe(1)
  expect(q.ratio(1, 1440, 900)).toBe(1)
  expect(q.ratio(1.8, 1920, 1080)).toBeGreaterThanOrEqual(0.9)
  expect(q.ratio(1.8, 1920, 1080)).toBeLessThan(1.8)
  q.reset()
  expect(q.reduced).toBe(false)
})

it('桌面持续低于目标帧率后使用湿坯预览，启动及偶发延迟不触发', () => {
  const q = new MotionQuality()
  for (let i = 0; i < 3; i++) q.sample(0.2, true)
  for (let i = 0; i < 180; i++) q.sample(i % 18 === 0 ? 1 / 30 : 1 / 60, true)
  expect(q.reduced).toBe(false)
  for (let i = 0; i < 20; i++) q.sample(1 / 30, true)
  expect(q.reduced).toBe(true)
  q.reset()
  for (let i = 0; i < 10; i++) q.sample(1 / 19.5, true)
  expect(q.reduced).toBe(true)
})
