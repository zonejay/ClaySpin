import { clamp, dimensions, N, type Clay } from '../model/clay'
import { coverage, glazes } from '../model/glaze'
import { findOrder, target, type Order } from './orders'
import type { Piece } from './piece'

export const rules = {
  profile: 50,
  size: 25,
  glaze: 15,
  finish: 10,
  baseCoins: 12,
  bonus: 26,
  firstGlaze: 4,
}

// Symmetric tolerance around the desired dimensions. A miniature with the
// right shape can still earn the full silhouette score.
function similarity(error: number, tolerance: number) {
  return 1 / (1 + (error / tolerance) ** 2)
}

export function compare(c: Clay, order: Order) {
  const size = dimensions(c)
  let error = 0,
    largest = 0,
    where = 0,
    spikes = 0
  for (let i = 0; i <= N; i++) {
    const delta = (2 * c.radius[i]) / size.diameter - (2 * target(order, i / N)) / order.diameter
    error += delta ** 2
    if (Math.abs(delta) > Math.abs(largest)) {
      largest = delta
      where = i / N
    }
    if (i && i < N) {
      const bend = (Math.abs(c.radius[i - 1] + c.radius[i + 1] - 2 * c.radius[i]) * N) / c.height
      spikes += Math.max(0, bend - 0.24)
    }
  }
  const profile = similarity(Math.sqrt(error / (N + 1)), 0.26)
  const finish = clamp(1 - spikes * 0.22)
  const differences = [
    {
      delta: size.height - order.height,
      goal: order.height,
      label: '器身',
      high: '高',
      low: '矮',
      less: '把口沿向下压一点',
      more: '捏住泥壁再向上提拉',
    },
    {
      delta: size.mouth - order.mouth,
      goal: order.mouth,
      label: order.id === 'vase' ? '瓶口' : order.id === 'cup' ? '杯口' : '碗口',
      high: '宽',
      low: '窄',
      less: '把最上沿向里收一点',
      more: '把口沿轻轻向外带',
    },
    {
      delta: size.diameter - order.diameter,
      goal: order.diameter,
      label: '器身',
      high: '宽',
      low: '窄',
      less: '把最宽处向内收一些',
      more: '让腹部再向外鼓一些',
    },
  ]
    .map((d) => ({ ...d, error: Math.abs(d.delta) / d.goal }))
    .sort((a, b) => b.error - a.error)
  const match = differences.reduce((s, d) => s + similarity(d.error, 0.32), 0) / 3
  const d = differences[0]
  const region = where > 0.8 ? '口沿' : where > 0.26 ? '腹部' : '底部'
  const sizeTip =
    d.label +
    '比目标' +
    (d.delta > 0 ? d.high : d.low) +
    ' ' +
    Math.abs(d.delta).toFixed(1) +
    ' cm，' +
    (d.delta > 0 ? d.less : d.more) +
    '。'
  const profileTip = region + (largest > 0 ? '偏宽，向内轻收一些。' : '偏窄，向外轻带一些。')
  const advice =
    d.error > 0.065
      ? sizeTip
      : profile < 0.91
        ? profileTip
        : finish < 0.9
          ? '局部转折偏硬，用海绵轻轻抹平。'
          : '器型已经很接近了，留住这份手感。'
  return { profile, match, finish, advice, sizeTip, profileTip, worst: d.error }
}

export function score(piece: Piece) {
  const order = findOrder(piece.orderId)
  if (!order) return null
  const shape = compare(piece.clay, order)
  const painted = clamp(coverage(piece.layer, piece.clay, order.pigment) / 0.75)
  const parts = {
    轮廓: Math.round(shape.profile * rules.profile),
    尺寸: Math.round(shape.match * rules.size),
    釉色: Math.round(painted * rules.glaze),
    表面: Math.round(shape.finish * rules.finish),
  }
  const total = clamp(
    Object.values(parts).reduce((a, b) => a + b, 0),
    0,
    100,
  )
  const tips = [
    {
      loss: rules.glaze - parts.釉色,
      text: '试着让' + glazes[order.pigment - 1].name + '釉覆盖更多器壁，留一点底足。',
    },
    { loss: rules.size - parts.尺寸, text: shape.sizeTip },
    { loss: rules.profile - parts.轮廓, text: shape.profileTip },
    { loss: rules.finish - parts.表面, text: '转折处有些生硬，下次用海绵慢慢抹平。' },
  ].sort((a, b) => b.loss - a.loss)
  const feedback = total >= 99 ? '比例和釉色都很贴合委托，留住这份手感。' : tips[0].text
  return { total, parts, feedback, reward: rules.baseCoins + Math.round((rules.bonus * total) / 100) }
}
