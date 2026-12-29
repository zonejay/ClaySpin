import { lump } from '../model/clay'
import type { Pigment } from '../model/glaze'

export type OrderId = 'cup' | 'vase' | 'bowl' | 'free'
export interface Order {
  id: Exclude<OrderId, 'free'>
  title: string
  brief: string
  height: number
  diameter: number
  mouth: number
  pigment: Pigment
  // Normalized height, actual radius in cm.
  points: [number, number][]
}

export const orders: Order[] = [
  {
    id: 'cup',
    title: '清晨茶盏',
    brief: '想要一杯握在手里暖暖的茶，杯口稍微敞开些。',
    height: 8,
    diameter: 10,
    mouth: 10,
    pigment: 1,
    points: [
      [0, 3.05],
      [0.09, 3.38],
      [0.24, 3.87],
      [0.4, 4.18],
      [0.64, 4.42],
      [0.84, 4.65],
      [1, 5],
    ],
  },
  {
    id: 'vase',
    title: '一枝春',
    brief: '替我做个圆肚细口的花瓶，只插一枝花。',
    height: 20,
    diameter: 13,
    mouth: 5,
    pigment: 2,
    points: [
      [0, 3.8],
      [0.08, 4.94],
      [0.2, 6.06],
      [0.33, 6.5],
      [0.45, 6.19],
      [0.57, 5.38],
      [0.71, 3.42],
      [0.84, 2.33],
      [0.93, 2.25],
      [1, 2.5],
    ],
  },
  {
    id: 'bowl',
    title: '檐下浅碗',
    brief: '我想盛几颗青梅，碗要浅一点，边缘向外舒展。',
    height: 6,
    diameter: 18,
    mouth: 18,
    pigment: 3,
    points: [
      [0, 3.45],
      [0.08, 3.98],
      [0.22, 5.42],
      [0.43, 6.85],
      [0.65, 7.84],
      [0.84, 8.49],
      [1, 9],
    ],
  },
]

export const findOrder = (id: OrderId) => orders.find((order) => order.id === id)
export const clayFor = (id: OrderId) => {
  switch (id) {
    case 'bowl':
      return lump(3.55, 4.88)
    case 'vase':
      return lump(5.8, 5.1)
    case 'free':
      return lump(4.85, 4.4)
    case 'cup':
      return lump()
  }
}

// Cubic Hermite interpolation with flat extrema prevents overshoot at
// the vase belly. Only guidance and scoring ever sample this profile.
export function target(order: Order, t: number) {
  const p = order.points
  let i = 0
  while (i < p.length - 2 && p[i + 1][0] < t) i++
  const slope = (j: number) => (p[j + 1][1] - p[j][1]) / (p[j + 1][0] - p[j][0])
  const tangent = (j: number) => {
    if (j === 0) return slope(0)
    if (j === p.length - 1) return slope(j - 1)
    const a = slope(j - 1),
      b = slope(j)
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  }
  const d = p[i + 1][0] - p[i][0]
  const s = (t - p[i][0]) / d
  return (
    p[i][1] * (1 + 2 * s) * (1 - s) ** 2 +
    p[i + 1][1] * s * s * (3 - 2 * s) +
    d * s * (1 - s) * ((1 - s) * tangent(i) - s * tangent(i + 1))
  )
}
