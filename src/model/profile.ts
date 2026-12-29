import { boreAt, bottom, inner, mix, N, sample, type Clay } from './clay'

const BEVEL = 6
const TOP = 10
export const SOLID_RINGS = N + 2 * BEVEL + TOP + 1
export const MAX_RINGS = 2 * N + 4 * BEVEL + TOP + 1

/** Cross-section shared by the indexed surface and the software preview.
 * Distances are in cm. The normals are radial and vertical components. */
export class VesselProfile {
  readonly radii = new Float64Array(MAX_RINGS)
  readonly heights = new Float64Array(MAX_RINGS)
  readonly radial = new Float64Array(MAX_RINGS)
  readonly vertical = new Float64Array(MAX_RINGS)
  readonly grooves = new Float32Array(MAX_RINGS)
  readonly polish = new Float32Array(MAX_RINGS)
  count = 0
  extent = 0

  update(c: Clay) {
    this.outline(c)
    this.extent = 0
    for (let j = 0; j < this.count; j++) {
      const prev = Math.max(j - 1, 0),
        next = Math.min(this.count - 1, j + 1)
      const dr = this.radii[next] - this.radii[prev]
      const dy = this.heights[next] - this.heights[prev]
      const len = Math.hypot(dr, dy) || 1
      this.radial[j] = dy / len
      this.vertical[j] = -dr / len
      const t = this.heights[j] / c.height
      this.grooves[j] = sample(c.grooves, t)
      this.polish[j] = sample(c.polish, t)
      this.extent = Math.max(this.extent, this.radii[j])
    }
  }

  private add(r: number, y: number) {
    this.radii[this.count] = r
    this.heights[this.count++] = y
  }

  private outline(c: Clay) {
    this.count = 0
    const h = c.height
    const foot = 0.12
    const lip = Math.min(0.22, c.wall[N] * 0.46)
    const rim = c.radius[N] - c.grooves[N]
    const bore = inner(c, 1)
    const floor = bottom(c)
    const floorT = (floor - foot) / (h - lip - foot)
    const inside = Math.min(lip, (h - floor) * 0.25)
    const fillet = Math.min(0.28, (h - floor) * 0.18, inner(c, floorT) * 0.6)
    for (let i = 0; i < BEVEL; i++) {
      const a = ((i / BEVEL) * Math.PI) / 2
      this.add(c.radius[0] - c.grooves[0] - foot * (1 - Math.sin(a)), foot * (1 - Math.cos(a)))
    }
    for (let i = 0; i <= N; i++) {
      this.add(c.radius[i] - c.grooves[i], mix(foot, h - lip, i / N))
    }
    const shoulder = Math.min((rim - bore - lip - inside) * 0.65, 0.72 * (1 - c.opening))
    for (let i = 1; i <= BEVEL; i++) {
      const a = ((i / BEVEL) * Math.PI) / 2
      this.add(rim - lip * (1 - Math.cos(a)) - (shoulder * i) / BEVEL, h - lip + lip * Math.sin(a))
    }
    for (let i = 1; i <= TOP; i++) {
      this.add(mix(rim - lip - shoulder, c.opening ? bore + inside : rim * 0.055, i / TOP), h)
    }
    if (!c.opening) return
    for (let i = 1; i <= BEVEL; i++) {
      const a = ((i / BEVEL) * Math.PI) / 2
      this.add(bore + inside * (1 - Math.sin(a)), h - inside * (1 - Math.cos(a)))
    }
    for (let i = 1; i <= N; i++) {
      const y = mix(h - inside, floor + fillet, i / N)
      this.add(boreAt(c, y), y)
    }
    for (let i = 1; i <= BEVEL; i++) {
      const a = ((i / BEVEL) * Math.PI) / 2
      const y = floor + fillet * (1 - Math.sin(a))
      const r = boreAt(c, y)
      this.add(r - Math.min(fillet, r * 0.76) * (1 - Math.cos(a)), y)
    }
  }

  // Keep the bevels and lip intact. Only merge near-linear wall strips.
  next(row: number) {
    const startInner = N + 3 * BEVEL + TOP
    let to = row + 1
    if (row >= BEVEL && row < BEVEL + N) to = Math.min(row + 8, BEVEL + N)
    else if (row >= startInner && row < startInner + N) to = Math.min(row + 8, startInner + N)
    while (to > row + 1 && !this.straight(row, to)) to--
    return to
  }

  private straight(from: number, to: number) {
    const { radii, radial, vertical, grooves, polish } = this
    if (grooves[from] || grooves[to]) return false
    for (let j = from + 1; j < to; j++) {
      const t = (j - from) / (to - from)
      // Bound radial error to 0.05 mm and preserve local changes in the
      // normal and polish that carry highlights.
      if (
        grooves[j] ||
        Math.abs(radii[j] - mix(radii[from], radii[to], t)) > 0.005 ||
        Math.abs(vertical[j] - mix(vertical[from], vertical[to], t)) > 0.012 ||
        Math.abs(radial[j] - mix(radial[from], radial[to], t)) > 0.012 ||
        Math.abs(polish[j] - mix(polish[from], polish[to], t)) > 0.02
      )
        return false
    }
    return true
  }
}
