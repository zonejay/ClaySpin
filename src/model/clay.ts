// Dimensions in cm. Equal height intervals are resampled after every pull.
export const N = 112
export const MIN_WALL = 0.28
export const FLOOR = 0.63
export const clamp = (v: number, min = 0, max = 1) => Math.max(min, Math.min(max, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t))

export interface Clay {
  height: number
  radius: Float64Array
  wall: Float64Array
  grooves: Float64Array
  polish: Float64Array
  opening: number
  mass: number
}

export function sample(values: Float64Array, t: number) {
  const i = clamp(t) * N
  const a = Math.min(Math.floor(i), N - 1)
  return mix(values[a], values[a + 1], i - a)
}

export function copyClay(c: Clay): Clay {
  return {
    ...c,
    radius: c.radius.slice(),
    wall: c.wall.slice(),
    grooves: c.grooves.slice(),
    polish: c.polish.slice(),
  }
}

export function bottom(c: Clay) {
  return mix(c.height, FLOOR, c.opening)
}

// Convert physical height to the height samples used between the two bevels.
export function boreAt(c: Clay, y: number) {
  const lip = Math.min(0.22, c.wall[N] * 0.46)
  return inner(c, (y - 0.12) / (c.height - lip - 0.12))
}

export function inner(c: Clay, t: number) {
  return Math.max(0.1, sample(c.radius, t) - sample(c.wall, t)) * c.opening ** 0.4
}

function frustum(a: number, b: number, h: number) {
  return (Math.PI * h * (a * a + a * b + b * b)) / 3
}

export function volume(c: Clay) {
  const dz = c.height / N
  const floor = bottom(c)
  // Only the cut through the floor needs interpolation. Each higher
  // frustum starts on the preceding ring, so reuse that inner radius
  // across neighbours during the wall-thickness search.
  const scale = c.opening ** 0.4
  let lower = c.opening ? inner(c, floor / c.height) : 0
  let result = 0
  for (let i = 1; i <= N; i++) {
    const z = i * dz
    result += frustum(c.radius[i - 1], c.radius[i], dz)
    if (z > floor) {
      const start = Math.max(floor, z - dz)
      const upper = Math.max(0.1, c.radius[i] - c.wall[i]) * scale
      result -= frustum(lower, upper, z - start)
      lower = upper
    }
  }
  return result
}

// A compact, C2 continuous kernel avoids creases at the edge of the hand.
export function kernel(distance: number, reach: number) {
  return Math.max(0, 1 - (distance / reach) ** 2) ** 3
}

export function lump(height = 4.1, radius = 3.85): Clay {
  const c: Clay = {
    height,
    opening: 0,
    mass: 0,
    radius: new Float64Array(N + 1),
    wall: new Float64Array(N + 1).fill(1),
    grooves: new Float64Array(N + 1),
    polish: new Float64Array(N + 1),
  }
  for (let i = 0; i <= N; i++) {
    const t = i / N
    const shoulder = Math.max(0, (t - 0.48) / 0.54)
    c.radius[i] = radius * (0.96 + 0.054 * Math.sin(t * 4.8) - 0.34 * shoulder ** 3 - 0.105 * (1 - t) ** 12)
  }
  c.mass = volume(c)
  return c
}

// Find the least change of thickness that conserves clay, favoring the
// contact region. The outside silhouette is never globally rescaled.
function balance(c: Clay, local?: Float64Array) {
  const original = c.wall.slice()
  let lo = -8,
    hi = 8,
    error = 0
  for (let pass = 0; pass < 19; pass++) {
    const change = (lo + hi) / 2
    for (let i = 0; i <= N; i++) {
      c.wall[i] = clamp(
        original[i] + change * (local ? 0.34 + local[i] : 1),
        MIN_WALL + c.grooves[i],
        c.radius[i] - 0.16,
      )
    }
    error = volume(c) / c.mass - 1
    if (Math.abs(error) < 0.0001) return true
    if (error < 0) lo = change
    else hi = change
  }
  return Math.abs(error) < 0.001
}

// Only the initial solid can be opened. A partial press is persistent.
export function press(start: Clay, depth: number) {
  if (start.opening >= 1 || depth <= 0) return copyClay(start)
  const c = copyClay(start)
  const p = (c.opening = start.opening + depth > 0.9999 ? 1 : start.opening + depth)
  const expansion = p ** 2 - start.opening ** 2
  const height0 = start.height / (1 + 0.28 * start.opening ** 2)
  c.height = height0 * (1 + 0.28 * p ** 2)
  const width = start.radius[0] / (0.855 + 0.043 * start.opening ** 2)
  for (let i = 0; i <= N; i++) {
    const t = i / N
    c.radius[i] += width * expansion * (0.043 + 0.087 * t + 0.34 * t ** 5)
  }
  balance(c)
  return c
}

export interface Grab {
  at: number // normalized height, fixed at pointerdown
  radial: number // signed distance away from the axis in cm
  vertical: number // signed distance upwards in cm
}

export function shape(start: Clay, grab: Grab) {
  if (start.opening < 1) return { clay: copyClay(start), limited: false }
  const at = clamp(grab.at)
  const reach = clamp(4.5 / start.height, 0.315, 0.54)
  const weights = new Float64Array(N + 1)
  let limited = false

  function attempt(amount: number) {
    const c = copyClay(start)
    const dy = grab.vertical * amount
    const h = (c.height = clamp(start.height + dy, 2.5, 29))
    if (Math.abs(h - start.height - dy) > 0.01) limited = true
    // Stretch the section below the fingers, carrying the upper portion
    // along. Keep the height map monotone even on deep compression.
    const grip = Math.max(0.32, at)
    const gripY = grip * start.height
    const stretch = h > start.height ? h - start.height : 0
    for (let i = 0; i <= N; i++) {
      const y = (i * h) / N
      const t =
        stretch === 0
          ? i / N
          : (y >= gripY + stretch ? y - stretch : (y * gripY) / (gripY + stretch)) / start.height
      const w = (weights[i] = kernel(t - at, reach))
      const widening = (start.height - h) * (h < start.height ? 0.16 : 0.028)
      const r = sample(start.radius, t) + (grab.radial * amount + widening) * w
      c.radius[i] = clamp(r, 0.56, 12)
      if (c.radius[i] !== r) limited = true
      c.wall[i] = sample(start.wall, t)
      c.grooves[i] = sample(start.grooves, t)
      c.polish[i] = sample(start.polish, t)
    }
    // Project extreme edits onto a Lipschitz profile and soften sharp joins.
    const slope = (2.35 * h) / N
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 1; i <= N; i++) {
        const j = pass ? N - i : i
        const prev = c.radius[j + (pass ? 1 : -1)]
        const next = clamp(c.radius[j], prev - slope, prev + slope)
        if (Math.abs(next - c.radius[j]) > 0.01) limited = true
        c.radius[j] = next
      }
    }
    const raw = c.radius.slice()
    for (let i = 1; i < N; i++) {
      c.radius[i] += (raw[i - 1] + raw[i + 1] - 2 * raw[i]) * 0.23 * weights[i]
    }
    return balance(c, weights) ? c : undefined
  }

  const full = attempt(1)
  if (full) return { clay: full, limited }
  // Excessive pulls run out of material. Stop at the last safe displacement.
  let lo = 0,
    hi = 1
  let clay = copyClay(start)
  for (let pass = 0; pass < 10; pass++) {
    const mid = (lo + hi) / 2
    const next = attempt(mid)
    if (next) {
      lo = mid
      clay = next
    } else hi = mid
  }
  return { clay, limited: true }
}

export function dimensions(c: Clay) {
  return {
    height: c.height,
    diameter: 2 * Math.max(...c.radius),
    mouth: c.opening === 0 ? 0 : 2 * c.radius[N],
  }
}
