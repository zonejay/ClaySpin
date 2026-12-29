import { clamp, smooth } from '../model/clay'
import type { Stage } from './piece'

const durations = { bisque: 1.85, kiln: 4.2 }
export type Firing = keyof typeof durations
export function progress(phase: Firing, elapsed: number) {
  return clamp(elapsed / durations[phase])
}
export function temperature(t: number) {
  return smooth(t / 0.63) * (1 - smooth((t - 0.68) / 0.32))
}
export function nextStage(phase: Firing): Stage {
  return phase === 'bisque' ? 'glaze' : 'reveal'
}
