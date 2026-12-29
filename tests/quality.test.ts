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

it('手机分层预览优先保留静止时的像素密度，不改变桌面和普通 WebGL 预算', () => {
  const q = new MotionQuality()
  expect(q.ratio(1.6, 390, 844, true)).toBe(1.6)
  expect(q.ratio(1.8, 844, 390, true)).toBe(1.6)
  expect(q.ratio(1, 320, 568, true)).toBe(1)
  expect(q.ratio(1.8, 768, 1024, true) ** 2 * 768 * 1024).toBeCloseTo(1_300_000)
  expect(q.ratio(1.6, 390, 844)).toBe(1.15)
  expect(q.ratio(1.8, 1440, 900)).toBeCloseTo(Math.sqrt(1_300_000 / (1440 * 900)))
  expect(q.ratio(1.8, 1920, 1080)).toBe(0.9)
})

it('手机预览只在持续掉帧后退回原有分辨率，避免同一手势中反复切换画布', () => {
  const q = new MotionQuality()
  for (let i = 0; i < 10; i++) q.sample(1 / 19.5, true)
  expect(q.reduced).toBe(true)
  const phone = () => q.ratio(1.6, 390, 844, true)
  q.sampleTouchPreview(0.3)
  for (let i = 0; i < 240; i++) q.sampleTouchPreview(i % 20 === 0 ? 1 / 30 : 1 / 60)
  expect(phone()).toBe(1.6)
  for (let i = 0; i < 16; i++) q.sampleTouchPreview(1 / 30)
  expect(phone()).toBe(1.15)
  for (let i = 0; i < 240; i++) q.sampleTouchPreview(1 / 60)
  expect(q.reduced).toBe(true)
  expect(phone()).toBe(1.15)
  q.reset()
  expect(phone()).toBe(1.6)
})

it('连续触屏拉坯在 48–55 帧时先试高清预览，同速空转、桌面和釉面不受影响', () => {
  for (const rate of [48, 50, 55]) {
    const wet = new MotionQuality()
    const idleOrDesktop = new MotionQuality()
    const glaze = new MotionQuality()
    for (let i = 0; i < 12 * rate; i++) {
      if (!wet.reduced) wet.sample(1 / rate, true, true)
      idleOrDesktop.sample(1 / rate, true)
      glaze.sample(1 / rate, false, true)
    }
    expect(idleOrDesktop.reduced).toBe(false)
    expect(glaze.reduced).toBe(false)
    expect(wet.reduced).toBe(true)
    const pixels = () => wet.ratio(1.6, 390, 844, true)
    expect(pixels()).toBe(1.6)
    for (let i = 0; i < 600; i++) wet.sampleTouchPreview(1 / 60, true)
    expect(pixels()).toBe(1.6)
    for (let i = 0; i < 12 * rate; i++) wet.sampleTouchPreview(1 / rate, true)
    expect(pixels()).toBe(1.15)
  }
})

it('触屏拉坯偶尔错过一帧或遇到单次长任务，仍保持完整材质和高清预览', () => {
  const q = new MotionQuality()
  for (let i = 0; i < 1800; i++) {
    const dt = i % 600 === 0 ? 0.27 : i % 20 === 0 ? 1 / 30 : 1 / 60
    q.sample(dt, true, true)
    q.sampleTouchPreview(dt, true)
  }
  expect(q.reduced).toBe(false)
  expect(q.ratio(1.6, 390, 844, true)).toBe(1.6)
})

it('触屏连续拖动每五帧漏一次刷新时会切换，回到 60 帧后不会继续降档', () => {
  const q = new MotionQuality()
  for (let i = 0; i < 150; i++) {
    const dt = i % 5 === 4 ? 2 / 60 : 1 / 60
    if (q.reduced) q.sampleTouchPreview(dt, true)
    else q.sample(dt, true, true)
  }
  expect(q.reduced).toBe(true)
  for (let i = 0; i < 360; i++) q.sampleTouchPreview(1 / 60, true)
  expect(q.ratio(1.6, 390, 844, true)).toBe(1.6)
})
