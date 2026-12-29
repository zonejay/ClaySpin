import { expect, it } from 'vitest'
import { lump, press, shape } from '../src/model/clay'
import { carve } from '../src/model/trim'
import { VesselGeometry } from '../src/model/vessel'
import { stl } from '../src/model/stl'

it('以毫米导出 Z 轴朝上的封闭陶器网格，保留环槽和内腔', () => {
  const clay = carve(shape(press(lump(), 1), { at: 0.88, vertical: 3, radial: 0.52 }).clay, 0.55, 0.95)
  const g = new VesselGeometry(96)
  g.update(clay)
  const bytes = stl(g)
  const data = new DataView(bytes)
  const count = data.getUint32(80, true)
  expect(count).toBe(g.index!.count / 3)
  expect(bytes.byteLength).toBe(84 + 50 * count)
  let height = 0,
    inside = 0
  const read = (off: number) => data.getFloat32(off, true)
  for (let i = 0; i < count; i++) {
    const k = 84 + 50 * i
    const x = read(k + 12),
      y = read(k + 16),
      z = read(k + 20)
    height = Math.max(height, z)
    if (x * read(k) + y * read(k + 4) < -1) inside++
  }
  expect(height).toBeCloseTo(clay.height * 10)
  expect(inside).toBeGreaterThan(1000)
  // Dropping the final triangle must be detected before a file is offered.
  g.setIndex(Array.from(g.index!.array.slice(0, -3)))
  expect(() => stl(g)).toThrow()
})
