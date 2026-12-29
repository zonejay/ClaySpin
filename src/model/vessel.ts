import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Sphere,
  type Ray,
  type TypedArray,
} from 'three'
import { bottom, type Clay } from './clay'
import { VesselProfile, MAX_RINGS, SOLID_RINGS } from './profile'

/** Reusable surface of revolution. Increasing path runs up the outside,
 * over the lip and down inside. Only the UV seam is duplicated. */
export class VesselGeometry extends BufferGeometry {
  private readonly profile = new VesselProfile()
  private readonly sine: Float64Array
  private readonly cosine: Float64Array
  private readonly stride: number
  private readonly solid: BufferAttribute
  private readonly hollow: BufferAttribute
  private draft?: BufferGeometry
  private draftDirty = true

  constructor(readonly segments = 128) {
    super()
    this.stride = segments + 1
    this.sine = Float64Array.from({ length: this.stride }, (_, i) =>
      Math.sin(((i % segments) * 2 * Math.PI) / segments),
    )
    this.cosine = Float64Array.from({ length: this.stride }, (_, i) =>
      Math.cos(((i % segments) * 2 * Math.PI) / segments),
    )
    const capacity = MAX_RINGS * this.stride + 2
    for (const [name, size] of [
      ['position', 3],
      ['normal', 3],
      ['uv', 2],
      ['surface', 3],
    ] as const) {
      this.setAttribute(
        name,
        new BufferAttribute(new Float32Array(capacity * size), size).setUsage(DynamicDrawUsage),
      )
    }
    const idx = new Uint32Array(MAX_RINGS * segments * 6)
    let k = 0
    for (let i = 0; i < segments; i++) {
      idx[k++] = 0
      idx[k++] = i + 2
      idx[k++] = i + 1
    }
    for (let r = 1; r < MAX_RINGS; r++) k = this.strip(idx, k, r - 1, r)
    const capped = (rings: number) => {
      const stop = 3 * segments + 6 * segments * (rings - 1)
      const fan = idx.slice(0, stop + 3 * segments)
      const end = 1 + rings * this.stride
      for (let i = 0; i < segments; i++) {
        const a = end - this.stride + i
        fan.set([a, a + 1, end], stop + 3 * i)
      }
      return new BufferAttribute(fan, 1)
    }
    this.solid = capped(SOLID_RINGS)
    this.hollow = capped(MAX_RINGS)
  }

  private strip(buffer: TypedArray, k: number, from: number, to: number) {
    for (let i = 0; i < this.segments; i++) {
      const a = 1 + from * this.stride + i
      const b = 1 + to * this.stride + i
      buffer[k++] = a
      buffer[k++] = a + 1
      buffer[k++] = b
      buffer[k++] = b
      buffer[k++] = a + 1
      buffer[k++] = b + 1
    }
    return k
  }

  /** While rotating on slow devices, merge nearly straight strips of the
   * walls. Keep every angular segment, the foot, the lip, and engraved lines.
   * Picking and export always use this geometry's original full index. */
  motionSurface(): BufferGeometry {
    if (!this.draft) {
      this.draft = new BufferGeometry()
      for (const [name, attr] of Object.entries(this.attributes)) this.draft.setAttribute(name, attr)
      const indices = new Uint32Array(this.hollow.count)
      this.draft.setIndex(new BufferAttribute(indices, 1).setUsage(DynamicDrawUsage))
      this.draft.boundingSphere = this.boundingSphere
    }
    if (!this.draftDirty) return this.draft
    const { segments: n } = this
    const { count } = this.profile
    const index = this.draft.index!
    const buffer = index.array
    const full = this.index!.array
    buffer.set(full.subarray(0, 3 * n))
    let k = 3 * n
    for (let row = 0; row < count - 1;) {
      const to = this.profile.next(row)
      k = this.strip(buffer, k, row, to)
      row = to
    }
    buffer.set(full.subarray(-3 * n), k)
    k += 3 * n
    this.draft.setDrawRange(0, k)
    index.clearUpdateRanges()
    index.addUpdateRange(0, k)
    index.needsUpdate = true
    this.draftDirty = false
    return this.draft
  }

  override dispose() {
    this.draft?.dispose()
    super.dispose()
  }

  /** Restrict precise triangle tests to annuli the local ray can cross.
   * The fan caps and horizontal parts of the lip need testing too. */
  rayBands(ray: Ray, visit: (start: number, length: number) => void) {
    const { count, radii, heights } = this.profile
    const { origin: o, direction: d } = ray
    if (Math.abs(d.y) < 1e-6) {
      visit(0, this.index!.count)
      return
    }
    const radialSpeed = d.x * d.x + d.z * d.z
    const closest = radialSpeed ? -(o.x * d.x + o.z * d.z) / radialSpeed : 0
    const distance2 = (t: number) => (o.x + d.x * t) ** 2 + (o.z + d.z * t) ** 2
    const minRadius2 = distance2(closest)
    // Edges chord across each circle. Its inscribed polygon, not its vertex
    // radius, bounds the empty space inside a strip of triangles.
    const inset = Math.cos(Math.PI / this.segments)
    let start = -1,
      offset = 0
    let t = -o.y / d.y,
      r = 0,
      at = distance2(t)
    for (let i = 0; i <= count; i++) {
      const cap = i === 0 || i === count
      const nextR = i === count ? 0 : radii[i]
      const nextT = i === count ? t : (Math.fround(heights[i]) - o.y) / d.y
      const nextAt = distance2(nextT)
      const nearest = (t - closest) * (nextT - closest) <= 0 ? minRadius2 : Math.min(at, nextAt)
      const inner = Math.max(0, Math.min(r, nextR) * inset - 1e-5)
      const outer = Math.max(r, nextR) + 1e-5
      if (nearest <= outer * outer && Math.max(at, nextAt) >= inner * inner) {
        if (start < 0) start = offset
      } else if (start >= 0) {
        visit(start, offset - start)
        start = -1
      }
      offset += this.segments * (cap ? 3 : 6)
      t = nextT
      r = nextR
      at = nextAt
    }
    if (start >= 0) visit(start, offset - start)
  }

  update(c: Clay) {
    this.draftDirty = true
    this.profile.update(c)
    const { count, radii, heights, radial, vertical, grooves, polish, extent } = this.profile
    const { position, normal, uv, surface } = this.attributes
    const { segments: n, stride } = this
    const end = 1 + count * stride
    const floor = bottom(c)
    position.setXYZ(0, 0, 0, 0)
    normal.setXYZ(0, 0, -1, 0)
    position.setXYZ(end, 0, floor, 0)
    normal.setXYZ(end, 0, 1, 0)
    uv.setXY(end, 0.5, floor / c.height)
    surface.setXYZ(end, c.opening, 0, 0)
    for (let j = 0; j < count; j++) {
      const r = radii[j],
        y = heights[j]
      const t = y / c.height
      const inward = j >= SOLID_RINGS ? c.opening : 0
      for (let i = 0; i <= n; i++) {
        const k = 1 + j * stride + i
        position.setXYZ(k, r * this.sine[i], y, r * this.cosine[i])
        normal.setXYZ(k, radial[j] * this.sine[i], vertical[j], radial[j] * this.cosine[i])
        uv.setXY(k, i / n, t)
        surface.setXYZ(k, inward, grooves[j], polish[j])
      }
    }
    this.setIndex(c.opening ? this.hollow : this.solid)
    for (const a of [position, normal, uv, surface]) {
      if (!(a instanceof BufferAttribute)) continue
      a.clearUpdateRanges()
      a.addUpdateRange(0, (end + 1) * a.itemSize)
      a.needsUpdate = true
    }
    // The extrema are known from the profile. Avoid three full vertex scans
    // on each movement and ignore unused storage when reverting to a lump.
    const radius = Math.fround(extent)
    const h = Math.fround(c.height)
    this.boundingBox ??= new Box3()
    this.boundingBox.min.set(-radius, 0, -radius)
    this.boundingBox.max.set(radius, h, radius)
    this.boundingSphere ??= new Sphere()
    this.boundingSphere.center.set(0, h / 2, 0)
    this.boundingSphere.radius = Math.hypot(radius, h / 2) + 1e-5
  }
}
