import { clamp, mix, sample, type Clay } from './clay'

export const glazes = [
  { id: 1, name: '米白', color: '#f4e6ca', cost: 0 },
  { id: 2, name: '青瓷绿', color: '#81b4a0', cost: 0 },
  { id: 3, name: '靛蓝', color: '#435e91', cost: 0 },
  { id: 4, name: '琥珀', color: '#d08836', cost: 0 },
  { id: 5, name: '乌金', color: '#453d35', cost: 45 },
  { id: 6, name: '粉青', color: '#acd6d1', cost: 65 },
] as const
export type Pigment = (typeof glazes)[number]['id']
export type PaintTool = 'dip' | 'brush' | 'erase'
export const WIDTH = 512
export const ROWS = 192
export const blank = (): Uint8Array => new Uint8Array(WIDTH * ROWS * 2)
export const foot = (height: number) => clamp(0.48 / height, 0.038, 0.16)
export interface PaintPoint {
  u: number
  t: number
  inside: boolean
}

// Two charts share the lip. Row 0 is the foot, the final row is the inner floor.
function row(t: number, inside: boolean) {
  const y = Math.round(clamp(t) * (ROWS - 1))
  return inside ? 2 * ROWS - 1 - y : y
}

export function dip(base: Uint8Array, height: number, boundary: number, color: Pigment) {
  const layer = base.slice()
  const bottom = Math.max(foot(height), boundary)
  layer.fill(color, row(bottom, false) * WIDTH, (row(bottom, true) + 1) * WIDTH)
  return layer
}

// Write only on the in-progress copy, wrapping the shortest way through u=0.
export function paint(layer: Uint8Array, c: Clay, a: PaintPoint, b: PaintPoint, color: Pigment | 0) {
  const du = b.u - a.u - Math.round(b.u - a.u)
  const steps = Math.max(1, Math.ceil(Math.hypot(du * WIDTH, (b.t - a.t) * ROWS) / 2))
  for (let i = 0; i <= steps; i++) {
    const t = mix(a.t, b.t, i / steps)
    const x = Math.round((a.u + (du * i) / steps) * WIDTH)
    const y = row(t, i * 2 < steps ? a.inside : b.inside)
    const rx = Math.max(2, (0.4 * WIDTH) / (2 * Math.PI * sample(c.radius, t)))
    const ry = Math.max(2, (0.4 * ROWS) / c.height)
    const first = row(foot(c.height), false)
    for (let j = Math.max(first, Math.ceil(y - ry)); j <= Math.min(2 * ROWS - 1, y + ry); j++) {
      const dx = Math.round(rx * Math.sqrt(Math.max(0, 1 - ((j - y) / ry) ** 2)))
      for (let k = x - dx; k <= x + dx; k++) {
        layer[j * WIDTH + (((k % WIDTH) + WIDTH) % WIDTH)] = color
      }
    }
  }
}

/** Surface-area weighted exterior coverage, excluding the unglazed foot. */
export function coverage(layer: Uint8Array, c: Clay, color: Pigment) {
  let covered = 0,
    area = 0
  for (let y = row(foot(c.height), false); y < ROWS; y++) {
    const r = sample(c.radius, y / ROWS)
    const dr = sample(c.radius, (y + 1) / ROWS) - r
    const weight = r * Math.hypot(c.height / ROWS, dr)
    area += weight * WIDTH
    for (let x = 0; x < WIDTH; x++) if (layer[y * WIDTH + x] === color) covered += weight
  }
  return clamp(covered / area)
}

// Pull a few beads of each glaze down over the layer beneath it. Work from
// the original chart, so a long stroke cannot feed back into itself.
export function flow(layer: Uint8Array, c: Clay) {
  const next = layer.slice()
  const first = row(foot(c.height), false)
  const rowsPerCm = ROWS / c.height
  for (let y = first + 1; y < ROWS; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const pigment = layer[y * WIDTH + x]
      if (!pigment || pigment === layer[(y - 1) * WIDTH + x]) continue
      const a = ((x + 0.5) / WIDTH) * Math.PI * 2
      const wave = 0.5 + 0.5 * Math.sin(11 * a + 1.5 * Math.sin(4 * a) + 0.4 * Math.sin(15 * a) + pigment)
      const bead = wave ** 5 * (0.7 + 0.27 * Math.cos(3 * a - pigment))
      const travel = Math.round(rowsPerCm * (0.052 + 0.078 * wave + 1.21 * bead))
      for (let k = y - 1; k >= Math.max(first, y - travel); k--) next[k * WIDTH + x] = pigment
    }
  }
  return next
}
