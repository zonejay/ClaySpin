import { smooth, clamp, type Clay } from '../model/clay'
import { SOLID_RINGS, VesselProfile } from '../model/profile'
import { lights, striations, angleIndex } from './mudLight'

// The 512-entry light table wraps with & 511. Add half a bin for nearest
// sampling and a full turn for outward normals (half a turn inside). This
// keeps both mirrored indices non-negative for u in [0, 512], so truncation
// during the mask also rounds to the nearest bin on the left-hand side.
const OUTWARD = 512.5
const INWARD = 256.5

interface Ring {
  r: number
  h: number
  lat: number
  shift: number
  shade: number
  mark: number
  groove: number
  v: number
}
function ring(): Ring {
  return { r: 0, h: 0, lat: 128, shift: OUTWARD, shade: 1, mark: 1, groove: 0, v: 0 }
}

/** Rasterize a surface of revolution, one pair of columns at a time.
 * Under orthographic projection each meridian at screen X intersects a
 * ring at Z = ±sqrt(r² − X²). Mirrored columns share visibility, but the
 * material rotates in object space and illumination stays in world space.
 */
export class Lathe {
  private rows: Ring[] = []
  private count = 0
  private pigment = 0
  private pitch = NaN
  private field = striations()
  private light = new Float32Array()
  private phase = 0
  private depth = new Float32Array()
  private pixels: Uint8ClampedArray = new Uint8ClampedArray()
  private width = 0
  private symmetry = 0
  private height = 0

  private profile = new VesselProfile()
  private piece?: Clay

  prepare(c: Clay, pitch: number, body: number) {
    if (this.pitch !== pitch || this.pigment !== body) {
      this.pitch = pitch
      this.pigment = body
      this.light = lights(pitch, body)
      this.piece = undefined
    }
    if (this.piece === c) return this.profile.extent
    const p = this.profile
    p.update(c)
    this.piece = c
    // Start on the axis under the foot.
    this.count = 1
    this.rows[0] ??= ring()
    for (let j = 0; j < p.count; j = p.next(j)) {
      const a = (this.rows[this.count] ??= ring())
      this.count++
      a.r = p.radii[j]
      a.h = p.heights[j]
      a.lat = Math.round((Math.atan2(p.vertical[j], Math.abs(p.radial[j])) / Math.PI + 0.5) * 255) << 9
      a.shift = p.radial[j] < 0 ? INWARD : OUTWARD
      const inward = j >= SOLID_RINGS ? c.opening : 0
      a.shade = (1 - inward * clamp((c.height - a.h) * 0.5, 0, 0.67)) * (0.68 + 0.32 * smooth(a.h / 0.55))
      a.mark = (1 - 0.88 * p.polish[j]) * (body === 1 ? 0.63 : 1)
      a.groove = p.grooves[j] * 255 * (body === 1 ? 0.85 : 1.35)
      a.v = ((a.h + a.r * 0.55) * 256) / Math.PI
    }
    // A cap is flat even at the rim of its fan.
    this.rows[this.count - 1].lat = 255 << 9
    return p.extent
  }

  draw(image: ImageData, x0: number, y0: number, scale: number, angle: number) {
    const pitch = this.pitch
    this.width = image.width
    this.height = image.height
    this.pixels = image.data
    this.phase = ((angle % (2 * Math.PI)) * 512) / Math.PI
    const radius = this.profile.extent
    if (this.depth.length < image.height) this.depth = new Float32Array(image.height)
    const c = scale * Math.cos(pitch),
      s = scale * Math.sin(pitch)
    this.symmetry = Math.round(2 * x0) - 1
    const minX = Math.max(0, Math.ceil(this.symmetry * 0.5))
    const maxX = Math.min(this.width - 1, this.symmetry / 2 + radius * scale)
    for (let x = minX; x <= maxX; x++) {
      this.depth.fill(-Infinity)
      const offset = (x - this.symmetry * 0.5) / scale
      let occludedTop = Infinity
      let occludedBottom = -Infinity
      let z0 = 0,
        u0 = 256,
        yA = y0
      let a = this.rows[0]
      for (let j = 1; j < this.count; j++) {
        const b = this.rows[j]
        if (a.r < offset && b.r < offset) {
          a = b
          continue
        }
        // Clip the two ends of each strip to this column before projection.
        let yB = y0 - b.h * c
        if (a.r < offset) yA = y0 - (a.h + ((b.h - a.h) * (offset - a.r)) / (b.r - a.r)) * c
        if (b.r < offset) yB = y0 - (a.h + ((b.h - a.h) * (offset - a.r)) / (b.r - a.r)) * c
        const z1 = b.r > offset ? Math.sqrt(b.r * b.r - offset * offset) : 0
        const u1 = z1 > 0 ? angleIndex(offset / b.r) : 256
        const f0 = yA + z0 * s,
          f1 = yB + z1 * s
        if (f1 < f0) {
          this.span(x, f1, f0, z1, z0, u1, u0, b, a)
          if (f0 < occludedTop || f1 > occludedBottom) {
            occludedTop = f1
            occludedBottom = f0
          } else {
            occludedTop = Math.min(occludedTop, f1)
            occludedBottom = Math.max(occludedBottom, f0)
          }
        }
        // A continuous interval of the front half hides any back spans
        // it contains. The column depth buffer handles partial overlaps.
        const b0 = yA - z0 * s,
          b1 = yB - z1 * s
        if (b0 < b1 && (b0 < occludedTop || b1 > occludedBottom))
          this.span(x, b0, b1, -z0, -z1, 512 - u0, 512 - u1, a, b)
        z0 = z1
        u0 = u1
        yA = yB
        a = b
      }
      if (a.r > offset) this.floor(x, offset, z0, yA, s, a)
    }
  }

  // Interpolating texture coordinates to the axis pinches the horizontal
  // rings. Project the flat top or inner floor directly in polar coordinates.
  private floor(x: number, offset: number, reach: number, origin: number, scale: number, ring: Ring) {
    const start = Math.max(0, Math.ceil(origin - reach * scale - 0.5))
    const end = Math.min(this.height, Math.ceil(origin + reach * scale - 0.5))
    const { light, pixels, width, field, depth, phase } = this
    const mirror = this.symmetry - x
    const up = (255 << 9) * 4
    const r = (light[up] - ring.groove) * ring.shade
    const g = (light[up + 1] - ring.groove) * ring.shade
    const b = (light[up + 2] - ring.groove) * ring.shade
    const mark = (light[up + 3] * ring.mark * ring.shade) / 128
    for (let y = start; y < end; y++) {
      const z = (y + 0.5 - origin) / scale
      if (z < depth[y]) continue
      const radius = Math.sqrt(offset * offset + z * z)
      const u = (Math.atan2(offset, z) * 512) / Math.PI
      const line = ((((ring.h + radius * 0.55) * 256) / Math.PI) & 511) << 10
      for (let side = 1; side >= -1; side -= 2) {
        if (side < 0 && (mirror < 0 || mirror === x)) break
        const k = 4 * (y * width + (side > 0 ? x : mirror))
        const grain = field[line | ((4096 - phase + u * side) & 1023)] * mark
        pixels[k] = r + grain
        pixels[k + 1] = g + grain
        pixels[k + 2] = b + grain
        pixels[k + 3] = 255
      }
    }
  }

  private span(
    x: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    u0: number,
    u1: number,
    a: Ring,
    b: Ring,
  ) {
    const start = Math.max(0, Math.ceil(y0 - 0.5)),
      end = Math.min(this.height, Math.ceil(y1 - 0.5))
    if (start >= end) return
    const width = this.width,
      depth = this.depth,
      field = this.field,
      pixels = this.pixels,
      lut = this.light
    const mirror = this.symmetry - x
    const stride = width * 4
    let kL = (start * width + mirror) * 4
    let k = (start * width + x) * 4
    const step = 1 / (y1 - y0)
    let t = (start + 0.5 - y0) * step
    // Interpolate the attributes of each end, keeping the inner loop
    // allocation-free. The lookup has 512 azimuths and the grain 1024.
    const i = (a.lat | ((a.shift + 0.5 * u0) & 511)) * 4
    const j = (b.lat | ((b.shift + 0.5 * u1) & 511)) * 4
    const red = (lut[i] - a.groove) * a.shade
    const grn = (lut[i + 1] - a.groove) * a.shade
    const blu = (lut[i + 2] - a.groove) * a.shade
    const mark = (lut[i + 3] * a.mark * a.shade) / 128
    const dr = (lut[j] - b.groove) * b.shade - red
    const dg = (lut[j + 1] - b.groove) * b.shade - grn
    const db = (lut[j + 2] - b.groove) * b.shade - blu
    const dm = (lut[j + 3] * b.mark * b.shade) / 128 - mark
    const iL = (a.lat | ((a.shift - 0.5 * u0) & 511)) * 4
    const jL = (b.lat | ((b.shift - 0.5 * u1) & 511)) * 4
    const redL = (lut[iL] - a.groove) * a.shade
    const grnL = (lut[iL + 1] - a.groove) * a.shade
    const bluL = (lut[iL + 2] - a.groove) * a.shade
    const markL = (lut[iL + 3] * a.mark * a.shade) / 128
    const drL = (lut[jL] - b.groove) * b.shade - redL
    const dgL = (lut[jL + 1] - b.groove) * b.shade - grnL
    const dbL = (lut[jL + 2] - b.groove) * b.shade - bluL
    const dmL = (lut[jL + 3] * b.mark * b.shade) / 128 - markL
    const single = mirror < 0 || mirror === x
    const v = a.v,
      dz = z1 - z0,
      du = u1 - u0,
      dv = b.v - v
    const base = u0 - this.phase + 4096
    const baseL = 4096 - u0 - this.phase
    for (let y = start; y < end; y++, k += stride, kL += stride, t += step) {
      const z = z0 + t * dz
      if (z < depth[y]) continue
      depth[y] = z
      const line = ((v + t * dv) & 511) << 10
      const m = field[line | ((base + t * du) & 1023)] * (mark + t * dm)
      pixels[k] = red + dr * t + m
      pixels[k + 1] = grn + dg * t + m
      pixels[k + 2] = blu + db * t + m
      pixels[k + 3] = 255
      if (single) continue
      const mL = field[line | ((baseL - t * du) & 1023)] * (markL + t * dmL)
      pixels[kL] = redL + drL * t + mL
      pixels[kL + 1] = grnL + dgL * t + mL
      pixels[kL + 2] = bluL + dbL * t + mL
      pixels[kL + 3] = 255
    }
  }
}
