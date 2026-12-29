import { expect, it } from 'vitest'
import { lump, press, shape, type Clay } from '../src/model/clay'
import { carve } from '../src/model/trim'
import { VesselGeometry } from '../src/model/vessel'
import { Lathe } from '../src/studio/lathe'
import { lights, striations } from '../src/studio/mudLight'

const lathe = new Lathe()
function render(clay: Clay, pitch: number, angle = 0, body = 0, width = 233) {
  const height = 255
  const pixels = new Uint8ClampedArray(width * height * 4)
  const scale = Math.min(15, 175 / clay.height)
  const x = width / 2
  const y = height / 2 + (Math.cos(pitch) * clay.height * scale) / 2
  lathe.prepare(clay, pitch, body)
  lathe.draw({ width, height, data: pixels } as ImageData, x, y, scale, angle)
  return { pixels, x, y, width, height, scale }
}

const base = lump()
const open = press(base, 1)
const cup = shape(open, { at: 0.8, vertical: 2.8, radial: 0.22 }).clay
const neck = shape(open, { at: 0.92, radial: -2.35, vertical: 10 }).clay
const bowl = shape(open, { at: 0.9, radial: 3.5, vertical: 0.5 }).clay

// Independent reference: fill projected triangles of the full 144-sector
// mesh at pixel centres. No shading, simplified index or profile sampling.
function silhouette(geometry: VesselGeometry, pitch: number, frame: ReturnType<typeof render>) {
  const { width, height, scale, x, y } = frame
  const mask = new Uint8Array(width * height)
  const pos = geometry.attributes.position
  const index = geometry.index!.array
  const py = new Float32Array(pos.count)
  const px = new Float32Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    px[i] = x + pos.getX(i) * scale
    py[i] = y + scale * (pos.getZ(i) * Math.sin(pitch) - pos.getY(i) * Math.cos(pitch))
  }
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i],
      b = index[i + 1],
      c = index[i + 2]
    const top = Math.ceil(Math.min(py[a], py[b], py[c]) - 0.5)
    const end = Math.ceil(Math.max(py[a], py[b], py[c]) - 0.5)
    for (let row = top; row < end; row++) {
      const v = row + 0.5
      let left = Infinity,
        right = -Infinity
      for (let j = 0; j < 3; j++) {
        const p = index[i + j],
          q = index[i + ((j + 1) % 3)]
        if (py[p] > v === py[q] > v) continue
        const u = px[p] + ((px[q] - px[p]) * (v - py[p])) / (py[q] - py[p])
        left = Math.min(left, u)
        right = Math.max(right, u)
      }
      mask.fill(1, row * width + Math.ceil(left - 0.5), row * width + Math.ceil(right - 0.5))
    }
  }
  return mask
}

it('湿坯在正视、斜视和俯视下与原始三维网格的投影一致', () => {
  const geometry = new VesselGeometry(144)
  for (const pitch of [0.012, 0.397, 1.54]) {
    for (const clay of [base, press(base, 0.42), cup, bowl, carve(neck, 0.66, 1)]) {
      geometry.update(clay)
      const frame = render(clay, pitch)
      const mask = silhouette(geometry, pitch, frame)
      let area = 0,
        miss = 0,
        interior = 0
      const { width, pixels } = frame
      for (let k = 0; k < mask.length; k++) {
        area += mask[k]
        if (!!mask[k] === !!pixels[4 * k + 3]) continue
        miss++
        if ([k - 1, k + 1, k - width, k + width].every((i) => mask[i] === mask[k])) interior++
      }
      expect(area).toBeGreaterThan(1000)
      expect(miss / area).toBeLessThan(0.003)
      expect(interior).toBe(0)
    }
  }
  geometry.dispose()
}, 10000)

it('转动时纹理移动，泥色切换、取消动作、奇偶宽度和整周旋转均不改变轮廓', () => {
  for (const width of [232, 233]) {
    const draw = (angle: number, body = 0) => render(cup, 0.397, angle, body, width).pixels
    const first = draw(0)
    for (const next of [draw(0.42), draw(1, 1), draw(-0.4, 2)]) {
      let moved = 0,
        asymmetric = 0
      for (let k = 0; k < next.length; k += 4) {
        if (next[k] !== first[k]) moved++
        const x = (k / 4) % width
        const reflected = k + 4 * (width - 1 - 2 * x)
        if (next[k + 3] !== first[k + 3] || next[k + 3] !== next[reflected + 3]) asymmetric++
      }
      expect(asymmetric).toBe(0)
      expect(moved).toBeGreaterThan(1000)
    }
    render(base, 1.54)
    expect(draw(2 * Math.PI).every((v, i) => v === first[i])).toBe(true)
  }
})

it('俯视时杯底的同半径泥纹随转盘一起旋转', () => {
  const first = render(open, Math.PI / 2)
  const turned = render(open, Math.PI / 2, Math.PI / 2)
  const { width, scale } = first
  const x = Math.floor(first.x)
  const y = Math.floor(first.y)
  const differences: number[] = []
  for (let d = 1; d < 1.9 * scale; d++) {
    const south = first.pixels[((y + d) * width + x) * 4]
    const east = turned.pixels[(y * width + x + d) * 4]
    differences.push(Math.abs(south - east))
  }
  expect(Math.max(...differences)).toBeLessThanOrEqual(1)
})

it('直壁圆筒正面两侧均按最近的光照方位取色，奇偶宽度的泥纹落在对应像素', () => {
  const clay = lump(8, 4)
  clay.radius.fill(4)
  const lut = lights(0, 0)
  const field = striations()
  // The centre scanline crosses the straight wall at exactly 4 cm.
  const line = (Math.floor(((4 + 4 * 0.55) * 256) / Math.PI) & 511) << 10
  for (const width of [232, 233]) {
    const { pixels, scale, x } = render(clay, 0, 0, 0, width)
    const expected = new Uint8ClampedArray(width * 4)
    for (let col = 0; col < width; col++) {
      const offset = (col + 0.5 - x) / (4 * scale)
      if (Math.abs(offset) > 1) continue
      const u = (Math.asin(offset) * 512) / Math.PI
      const i = ((128 << 9) | (Math.round(u / 2) & 511)) * 4
      const grain = field[line | ((4096 + u) & 1023)] * (lut[i + 3] / 128)
      for (let c = 0; c < 3; c++) expected[col * 4 + c] = lut[i + c] + grain
      expected[col * 4 + 3] = 255
    }
    expect(pixels.slice(127 * width * 4, 128 * width * 4)).toEqual(expected)
  }
})
