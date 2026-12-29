import { clamp, copyClay, kernel, MIN_WALL, N, type Clay } from './clay'

export function sponge(c: Clay, from: number, to: number) {
  const next = copyClay(c)
  const reach = clamp(1.65 / c.height, 0.06, 0.23)
  for (let i = 0; i <= N; i++) {
    const t = i / N
    const distance = t - clamp(t, Math.min(from, to), Math.max(from, to))
    const weight = kernel(distance, reach)
    next.polish[i] += weight * (1 - c.polish[i]) * 0.58
    if (i < 2 || i > N - 2 || !weight) continue
    const near = (c.radius[i - 2] + c.radius[i + 2] + 2 * (c.radius[i - 1] + c.radius[i + 1])) / 6
    // A wet sponge removes local burrs without flattening a broad curve.
    const delta = clamp((near - c.radius[i]) * weight * 0.35, -0.04, 0.04)
    next.radius[i] = Math.max(0.56, c.radius[i] + delta)
    next.wall[i] = clamp(c.wall[i] + delta, MIN_WALL + c.grooves[i], next.radius[i] - 0.16)
  }
  return next
}

export function carve(start: Clay, at: number, seconds: number) {
  const next = copyClay(start)
  const band = clamp(at, 0.05, 0.95)
  const width = Math.max(1.8 / N, 0.17 / start.height)
  for (let i = 1; i < N; i++) {
    const pressure = kernel(i / N - band, width) * (0.025 + 0.097 * clamp(seconds / 1.1))
    next.grooves[i] = Math.min(0.128, start.wall[i] - MIN_WALL, start.grooves[i] + pressure)
  }
  return next
}
