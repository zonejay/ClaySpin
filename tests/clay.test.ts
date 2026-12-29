import { describe, expect, it } from 'vitest'
import { displacement } from '../src/studio/controls'
import { clayFor } from '../src/game/orders'
import { bottom, FLOOR, inner, lump, MIN_WALL, N, press, shape, volume, type Clay } from '../src/model/clay'

function check(c: Clay) {
  expect(bottom(c)).toBeGreaterThanOrEqual(FLOOR - 1e-9)
  expect(Math.abs(volume(c) / c.mass - 1)).toBeLessThan(0.002)
  for (let i = 0; i <= N; i++) {
    expect(c.radius[i] - inner(c, i / N)).toBeGreaterThanOrEqual(MIN_WALL - 1e-8)
    expect(c.radius[i]).toBeGreaterThan(0)
  }
}
describe('泥量与壁厚', () => {
  it('内底在截面之间时，锥形泥壁体积仍与完整圆台之差一致', () => {
    const frustum = (a: number, b: number, h: number) => (Math.PI * h * (a * a + a * b + b * b)) / 3
    const clay = lump(9.37)
    for (let i = 0; i <= N; i++) {
      clay.radius[i] = 3 + (2 * i) / N
      clay.wall[i] = 0.7 - (0.25 * i) / N
    }
    for (const opening of [0, 0.002, 0.43, 0.85, 1]) {
      clay.opening = opening
      const floor = bottom(clay)
      const gain = opening ** 0.4
      const base = (2.3 + (2.25 * floor) / clay.height) * gain
      const bore = frustum(base, 4.55 * gain, clay.height - floor)
      expect(volume(clay)).toBeCloseTo(frustum(3, 5, clay.height) - bore, 9)
    }
  })

  it('从实心逐步开孔，保留内底', () => {
    const solid = lump()
    expect(inner(solid, 1)).toBe(0)
    let c = solid
    for (let i = 1; i <= 10; i++) {
      c = press(c, 0.1)
      expect(bottom(c)).toBeLessThan(solid.height)
      check(c)
    }
    expect(inner(c, 1)).toBeGreaterThan(2)
    expect(solid.opening).toBe(0)
  })
  it('提拉、收颈、扩口和压矮后泥量稳定', () => {
    let c = press(lump(6.1, 5.1), 1)
    for (const [at, radial, vertical] of [
      [0.7, 0, 12],
      [0.89, -2.8, 0],
      [1, 0.6, 0],
      [1, 0, -4],
    ]) {
      c = shape(c, { at, radial, vertical }).clay
      check(c)
    }
    expect(c.height).toBeCloseTo(15.808)
    expect(c.radius[N - 12]).toBeLessThan(c.radius[N / 2])
  })
  it('收腰不会牵动底或口沿', () => {
    const c = press(lump(), 1)
    const next = shape(c, { at: 0.5, radial: -1, vertical: 0 }).clay
    expect(next.radius[0]).toBeCloseTo(c.radius[0], 2)
    expect(next.radius[N]).toBeCloseTo(c.radius[N], 2)
    expect(next.radius[N / 2]).toBeCloseTo(c.radius[N / 2] - 1, 2)
  })
  it('极限操作有阻力且不会穿底或出现负半径', () => {
    let c = press(lump(), 1)
    for (const [at, radial, vertical] of [
      [1, 50, 100],
      [0.2, -42, -99],
      [0.5, 62, -1],
      [1, -9, 18],
    ]) {
      const next = shape(c, { at, radial, vertical })
      expect(next.limited).toBe(true)
      c = next.clay
      check(c)
    }
  })
})

it('左右手势镜像且脱离轮廓后仍以初始抓取点为准', () => {
  const start = { x: 400, y: 300, at: 0.6, side: 1, scale: 40, pitch: 0.35, touch: false }
  const a = displacement(start, { x: 340, y: 200 })
  const b = displacement({ ...start, x: 100, side: -1 }, { x: 160, y: 200 })
  expect(a).toEqual(b)
  expect(a.radial).toBeLessThan(0)
  expect(a.vertical).toBeGreaterThan(2)
})

it('连续拢颈时过渡平滑，压低和重复操作不产生明显泥量漂移', () => {
  let c = press(lump(5.8, 5.1), 1)
  for (const [at, radial, vertical] of [
    [0.73, 0, 12.58],
    [0.87, -2.3, 0],
    [1, -1.42, 0],
    [0.34, 1, 0],
    [0.04, -0.85, 0],
  ]) {
    c = shape(c, { at, radial, vertical }).clay
    check(c)
  }
  expect(c.radius[Math.round(N * 0.82)]).toBeLessThan(3.2)
  expect(c.radius[Math.round(N * 0.95)]).toBeLessThan(c.radius[N])
  let largest = 0
  for (let i = 0; i < 90; i++) {
    c = shape(c, {
      at: (i * 0.438) % 1,
      radial: Math.sin(i * 2.7) * 0.38,
      vertical: Math.cos(i * 1.3) * 0.36,
    }).clay
    largest = Math.max(largest, Math.abs(volume(c) / c.mass - 1))
  }
  expect(largest).toBeLessThan(0.002)
})

it('俯视时在任意方位向外拖都扩口，不意外提拉', () => {
  const start = {
    x: 300,
    y: 240,
    at: 1,
    side: 1,
    scale: 40,
    pitch: 1.54,
    touch: true,
    center: { x: 300, y: 360 },
  }
  expect(displacement(start, { x: 300, y: 200 })).toEqual({ radial: 1, vertical: 0, at: 1 })
  expect(displacement({ ...start, y: 480 }, { x: 300, y: 520 })).toEqual({ radial: 1, vertical: 0, at: 1 })
})

it('对四种起始泥量分别连续塑形 400 次，截面体积、内腔与底厚仍在安全范围', () => {
  // Keep exactly the same displacement sequence on each run.
  let seed = 1356802
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (const id of ['cup', 'vase', 'bowl', 'free'] as const) {
    let c = press(clayFor(id), 1)
    let maxDrift = 0
    let minWall = Infinity
    let minBore = Infinity
    let minBottom = Infinity
    for (let i = 0; i < 400; i++) {
      c = shape(c, {
        at: random(),
        radial: 2.1 * (random() - 0.5),
        vertical: 2.3 * (random() - 0.475),
      }).clay
      maxDrift = Math.max(maxDrift, Math.abs(volume(c) / c.mass - 1))
      minBottom = Math.min(minBottom, bottom(c))
      for (let j = 0; j <= N; j++) {
        minWall = Math.min(minWall, c.wall[j] - c.grooves[j])
        minBore = Math.min(minBore, c.radius[j] - c.wall[j])
      }
    }
    expect(maxDrift, id).toBeLessThan(0.002)
    expect(minWall, id).toBeGreaterThanOrEqual(MIN_WALL - 1e-9)
    expect(minBore, id).toBeGreaterThan(0)
    expect(minBottom, id).toBeGreaterThanOrEqual(FLOOR - 1e-9)
  }
}, 15000)
