import { expect, it } from 'vitest'
import { History } from '../src/game/history'
import { lump, press } from '../src/model/clay'
import { blank, dip, paint, coverage, WIDTH, ROWS } from '../src/model/glaze'

const c = press(lump(), 1)
it('浸釉留足，跨缝笔触只影响外壁，叠色和擦除可撤销', () => {
  const h = new History(blank())
  const base = dip(h.current, c.height, 0, 1)
  expect(base[0]).toBe(0)
  expect(coverage(base, c, 1)).toBeCloseTo(1)
  h.commit(base)
  const layer = base.slice()
  const a = { u: 0.97, t: 0.5, inside: false },
    b = { ...a, u: 0.03 }
  paint(layer, c, a, b, 3)
  h.commit(layer)
  const seam = (ROWS / 2) * WIDTH
  expect(layer[seam]).toBe(3)
  expect(layer[seam + WIDTH - 1]).toBe(3)
  expect(layer[seam + WIDTH / 2]).toBe(1)
  expect(layer[seam + ROWS * WIDTH]).toBe(1)
  const erased = h.current.slice()
  paint(erased, c, b, a, 0)
  h.commit(erased)
  expect(h.current[seam]).toBe(0)
  expect(h.undo()[seam]).toBe(3)
  expect(h.undo()[seam]).toBe(1)
  expect(h.redo()[seam]).toBe(3)
})
it('同一件作品可浸多种颜色，按实际外表面积计算覆盖率', () => {
  const top = dip(dip(blank(), c.height, 0.1, 2), c.height, 0.5, 3)
  expect(coverage(top, c, 2)).toBeGreaterThan(0.3)
  expect(coverage(top, c, 3)).toBeGreaterThan(0.4)
  expect(coverage(top, c, 1)).toBe(0)
})

import { flow, foot } from '../src/model/glaze'
it('流釉沿下缘垂落，保留内壁、底足和未操作的原图层', () => {
  const base = dip(blank(), c.height, 0.62, 3)
  const copy = base.slice()
  const layer = flow(base, c)
  expect(coverage(layer, c, 3)).toBeGreaterThan(coverage(base, c, 3))
  expect(layer.subarray(ROWS * WIDTH).every((v, i) => v === base[ROWS * WIDTH + i])).toBe(true)
  expect(layer.subarray(0, Math.floor(foot(c.height) * (ROWS - 1)) * WIDTH).every((v) => !v)).toBe(true)
  expect(base.every((v, i) => v === copy[i])).toBe(true)
})
