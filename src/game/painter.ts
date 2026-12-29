import { ref, type ShallowRef } from 'vue'
import { clamp, sample } from '../model/clay'
import { dip, foot, paint, type PaintPoint, type PaintTool, type Pigment } from '../model/glaze'
import type { Studio, Point } from '../studio/studio'
import type { Contact } from '../studio/controls'
import { paintHit } from '../studio/paint'
import type { Piece } from './piece'

export function usePainter(work: ShallowRef<Piece>) {
  const color = ref<Pigment>(1)
  const paintTool = ref<PaintTool>('dip')
  const boundary = ref(0.68)
  const liquid = ref({ top: 0, width: 0, depth: 0 })
  let last: PaintPoint | undefined
  let angle = 0
  let level = 0
  let active = false
  let layer: Uint8Array

  function project(studio: Studio) {
    const c = work.value.clay
    const t = boundary.value
    const width = Math.round(sample(c.radius, t) * studio.scale * 2)
    const top = Math.round(studio.project(0, c.height * t).y)
    const depth = Math.round((width * Math.sin(studio.pitch)) / 2)
    if (width !== liquid.value.width || top !== liquid.value.top || depth !== liquid.value.depth)
      liquid.value = { top, width, depth }
  }

  function begin(studio: Studio, p: Contact) {
    level = p.at
    layer = work.value.layer.slice()
    angle = studio.bench.wheel.rotation.y
    active = true
    last = undefined
  }

  function draw(studio: Studio, grip: Contact, p: Point) {
    const c = work.value.clay
    if (paintTool.value === 'dip') {
      boundary.value = clamp(
        level + (grip.y - p.y) / (grip.scale * c.height * Math.max(0.4, Math.cos(grip.pitch))),
        foot(c.height),
        1,
      )
      layer = dip(work.value.layer, c.height, boundary.value, color.value)
    } else {
      const hit = paintHit(studio, p)
      angle = studio.bench.wheel.rotation.y
      if (!hit) {
        last = undefined
        return
      }
      paint(layer, c, last ?? hit, hit, paintTool.value === 'erase' ? 0 : color.value)
      last = hit
    }
    return layer
  }

  function tick(studio: Studio) {
    project(studio)
    if (!active || !last || !studio.spinning) return
    const next = studio.bench.wheel.rotation.y
    const point = { ...last, u: (last.u - (next - angle) / (2 * Math.PI) + 1) % 1 }
    paint(layer, work.value.clay, last, point, paintTool.value === 'erase' ? 0 : color.value)
    last = point
    angle = next
    return layer
  }

  function end() {
    active = false
    last = undefined
  }
  return { color, paintTool, liquid, begin, draw, tick, end }
}
