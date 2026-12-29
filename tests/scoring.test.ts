import { expect, it } from 'vitest'
import { orders, target, type Order } from '../src/game/orders'
import { newPiece } from '../src/game/piece'
import { compare, score } from '../src/game/scoring'
import { N, press, shape } from '../src/model/clay'
import { dip } from '../src/model/glaze'

function exact(order: Order) {
  const p = newPiece(order.id)
  p.clay = press(p.clay, 1)
  p.clay.height = order.height
  p.clay.radius = p.clay.radius.map((_, i) => target(order, i / N))
  p.layer = dip(p.layer, p.clay.height, 0, order.pigment)
  return p
}

it.each(orders)('$title 的目标曲线获得满分，刻环不扣分，尺寸单独比较', (order) => {
  const p = exact(order)
  expect(score(p)?.total).toBe(100)
  p.clay.grooves[44] = 0.09
  expect(score(p)?.total).toBe(100)
  p.clay.radius = p.clay.radius.map((x) => x * 0.6)
  expect(score(p)?.parts.轮廓).toBe(50)
  expect(score(p)?.parts.尺寸).toBeLessThan(25)
})

it('提示瓶口偏宽的准确数值和调整方向', () => {
  const p = exact(orders[1])
  p.clay.radius = p.clay.radius.map((x, i) => x + 0.9 * (i / N) ** 12)
  expect(compare(p.clay, orders[1]).advice).toContain('瓶口比目标宽 1.8 cm，把最上沿向里收')
  expect(score(p)?.feedback).toContain('向里收')
})
it('自由创作不评分；低分也有奖励，尖刺影响表面分', () => {
  expect(score(newPiece('free'))).toBeNull()
  const p = exact(orders[2])
  p.clay.radius[60] += 0.5
  expect(score(p)?.parts.表面).toBeLessThan(10)
  expect(score(newPiece('vase'))?.reward).toBeGreaterThan(0)
})
it.each(orders)('$title 能从独立泥团拉到接近所需的尺寸', (order) => {
  const p = newPiece(order.id)
  expect(p.clay.opening).toBe(0)
  let c = press(p.clay, 1)
  c = shape(c, { at: 0.8, vertical: order.height - c.height, radial: 0 }).clay
  if (order.id === 'vase') c = shape(c, { at: 0.34, vertical: 0, radial: 1.05 }).clay
  if (order.id === 'bowl') c = shape(c, { at: 0.6, vertical: 0, radial: 1.88 }).clay
  c = shape(c, { at: 1, vertical: 0, radial: order.mouth / 2 - c.radius[N] }).clay
  p.clay = c
  p.layer = dip(p.layer, c.height, 0, order.pigment)
  const result = score(p)!
  expect(result.parts.尺寸).toBeGreaterThanOrEqual(23)
  expect(result.total).toBeGreaterThan(76)
  expect(result.total).toBeLessThanOrEqual(100)
})
