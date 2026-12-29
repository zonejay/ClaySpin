import { clamp, smooth } from '../model/clay'

// The lighting of wet clay depends on its world normal and the eye. Build
// the same studio lights into a small lookup indexed by latitude and azimuth.
const sun = [-0.85, 0.86, 0.32]
const rim = [0.55, 0.37, -0.84]
function unit(v: number[]) {
  const n = Math.hypot(...v)
  return v.map((x) => x / n)
}

export function lights(pitch: number, body: number) {
  const result = new Float32Array(256 * 512 * 4)
  const ey = Math.sin(pitch),
    ez = Math.cos(pitch)
  const [sx, sy, sz] = unit(sun)
  const [rx, ry, rz] = unit(rim)
  const [hx, hy, hz] = unit([sx, sy + ey, sz + ez])
  const sine = Float64Array.from({ length: 512 }, (_, i) => Math.sin((i * Math.PI) / 256))
  for (let j = 0; j < 256; j++) {
    const a = (j / 255 - 0.5) * Math.PI
    const y = Math.sin(a),
      r = Math.cos(a)
    for (let i = 0; i < 512; i++) {
      const x = r * sine[i],
        z = r * sine[(i + 128) & 511]
      const d = x * sx + y * sy + z * sz
      const light = smooth((d + 0.5) / 1.6)
      const edot = Math.max(0, y * ey + z * ez)
      const fx = 2 * x * edot,
        fy = 2 * y * edot - ey
      const window = smooth((0.2 - fx) / 0.82) * smooth((0.35 + fy) / 0.75)
      const shine = Math.max(0, x * hx + y * hy + z * hz)
      const sq = shine * shine
      const eighth = sq * sq * sq * sq
      const p16 = eighth * eighth
      const wet = p16 * p16 * p16 * sq
      const edge = Math.max(0, x * rx + y * ry + z * rz)
      const fresnel = 1 - edot
      let gloss =
        0.32 * wet +
        0.16 * wet * wet * wet +
        0.11 * window +
        0.048 * smooth((fy - 0.35) / 0.6) +
        0.29 * edge * edge * edge * edge +
        0.12 * fresnel * fresnel * fresnel +
        0.056 * smooth((0.1 - fx) / 0.86)
      let R = 0.41 + 0.47 * light + 0.045 * Math.max(0, -d)
      let G = 0.19 + 0.37 * light + 0.045 * Math.max(0, -d)
      let B = 0.105 + 0.26 * light + 0.045 * Math.max(0, -d)
      if (body === 2) {
        R = R * 0.61 + 0.006
        G = G * 0.64 + 0.006
        B = B * 0.79 + 0.006
        gloss *= 0.64
      } else if (body === 1) {
        R = 0.54 + 0.44 * light
        G = 0.46 + 0.452 * light
        B = 0.36 + 0.42 * light
        gloss *= 0.68
      }
      const k = (j * 512 + i) * 4
      result[k] = 255 * (R + gloss)
      result[k + 1] = 255 * (G + 0.92 * gloss)
      result[k + 2] = 255 * (B + 0.8 * gloss)
      result[k + 3] = 128 * (0.58 + 0.52 * light + 0.64 * wet)
    }
  }
  return result
}

export function striations() {
  const field = new Int8Array(1024 * 512)
  let seed = 7934
  const noise = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 24) / 255 - 0.5
  const warp = Float32Array.from({ length: 1024 }, (_, x) => Math.sin((x * 2 * Math.PI) / 1024) * 7.8)
  const wc = warp.map((a) => Math.cos(a) * 0.025)
  const ws = warp.map((a) => Math.sin(a) * 0.025)
  const lines = Float32Array.from({ length: 8192 }, (_, i) => {
    const ring = (i * Math.PI) / 4096
    return (
      8.4 * Math.sin(12 * ring + 1.2 * Math.sin(6 * ring)) +
      4.3 * Math.sin(41 * ring + 2 * Math.sin(9 * ring))
    )
  })
  const fine = Float32Array.from(
    { length: 1024 },
    (_, x) => 0.7 * Math.sin(Math.cos((x * 2 * Math.PI) / 1024) * 14),
  )
  for (let y = 0; y < 512; y++) {
    const h = (y * Math.PI) / 256
    const s = Math.sin(h),
      c = Math.cos(h)
    for (let x = 0; x < 1024; x++) {
      const ring = h + s * wc[x] + c * ws[x] + 0.009 * fine[x]
      const grit = 6 * (noise() + noise())
      field[y * 1024 + x] = Math.round(lines[(8192.5 + (ring * 4096) / Math.PI) & 8191] + grit - 0.4)
    }
  }
  return field
}

export function angleIndex(x: number) {
  return (Math.asin(clamp(x, -1, 1)) * 512) / Math.PI
}
