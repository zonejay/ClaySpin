import type { Point, Studio } from './studio'
import { clamp, type Clay } from '../model/clay'

export interface Contact extends Point {
  at: number
  side: number
  scale: number
  pitch: number
  touch: boolean
  belowTop?: boolean
  center?: Point
}

export function displacement(start: Contact, p: Point) {
  if (start.pitch > 1.18 && start.center) {
    const { x, y } = start.center
    const radial = Math.hypot(p.x - x, p.y - y) - Math.hypot(start.x - x, start.y - y)
    return { radial: radial / start.scale, vertical: 0, at: start.at }
  }
  const dx = (p.x - start.x) * start.side
  const dy = start.y - p.y
  // Forgive a little lateral motion on a vertical pull and vice versa.
  const radial = (Math.sign(dx) * Math.max(0, Math.abs(dx) - 0.09 * Math.abs(dy))) / start.scale
  const vertical =
    (Math.sign(dy) * Math.max(0, Math.abs(dy) - 0.08 * Math.abs(dx))) /
    (start.scale * Math.max(0.7, Math.cos(start.pitch)))
  return { radial, vertical, at: start.at }
}

interface Callbacks {
  clay: () => Clay
  start: (p: Contact) => boolean
  move: (start: Contact, p: Point) => void
  end: () => void
}

export class Controls {
  private pointers = new Map<number, Point>()
  private grip?: Contact
  private abort = new AbortController()

  constructor(
    private studio: Studio,
    private actions: Callbacks,
  ) {
    const canvas = studio.canvas
    const options = { signal: this.abort.signal }
    // The wheel owns its touch gestures through Pointer Events. Stop the
    // browser treating a fast release as a fling and swallowing the next
    // tap on a toolbar button. No blocking listener on touchmove.
    canvas.addEventListener(
      'touchstart',
      (event) => {
        if (event.cancelable) event.preventDefault()
      },
      { ...options, passive: false },
    )
    canvas.addEventListener('pointerdown', this.down, options)
    canvas.addEventListener('pointermove', this.move, options)
    canvas.addEventListener('pointerup', this.up, options)
    canvas.addEventListener('pointercancel', this.up, options)
    canvas.addEventListener('lostpointercapture', this.up, options)
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        if (!this.grip) studio.orbit(0, 0, Math.exp(-clamp(e.deltaY, -180, 180) * 0.0017))
      },
      { ...options, passive: false },
    )
    window.addEventListener('blur', this.clear, options)
    document.addEventListener('visibilitychange', this.clear, options)
  }

  private contact(p: Point, touch: boolean): Contact | undefined {
    const studio = this.studio
    const clay = this.actions.clay()
    const top = studio.project(0, clay.height)
    const scale = studio.scale
    const side = p.x < top.x ? -1 : 1
    const margin = touch ? 22 : 9
    let hit = studio.pick(p)
    if (!hit) {
      // Enlarge only the initial acquisition region, never a brush stroke.
      hit = studio.pick({ x: p.x - side * margin, y: p.y }) ?? studio.pick({ x: p.x, y: p.y + margin })
    }
    const center =
      Math.abs(p.x - top.x) < 2.05 * scale + margin && Math.abs(p.y - top.y) < scale * 1.1 + margin
    if (!hit && !(clay.opening < 1 && center)) return
    const at = hit ? clamp(hit.point.y / clay.height) : 1
    const belowTop = clay.opening < 1 && !center && at < 0.55
    return { ...p, belowTop, center: top, side, scale, touch, pitch: studio.pitch, at: at > 0.91 ? 1 : at }
  }

  private point(e: PointerEvent): Point {
    const rect = this.studio.canvas.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  private down = (e: PointerEvent) => {
    if (e.button !== 0) return
    const p = this.point(e)
    this.studio.canvas.setPointerCapture(e.pointerId)
    this.pointers.set(e.pointerId, p)
    if (this.pointers.size > 1) {
      this.finish()
      return
    }
    const grip = this.contact(p, e.pointerType !== 'mouse')
    if (grip && this.actions.start(grip)) {
      this.grip = grip
      this.studio.frozen = true
    }
  }

  private move = (e: PointerEvent) => {
    const prev = this.pointers.get(e.pointerId)
    if (!prev) return
    const p = this.point(e)
    // A pointerup often repeats the final pointermove. Do not rework the
    // same piece of clay twice (particularly visible with a wet sponge).
    if (p.x === prev.x && p.y === prev.y) return
    this.pointers.set(e.pointerId, p)
    if (this.grip) {
      this.actions.move(this.grip, p)
      return
    }
    const other = [...this.pointers.values()].find((q) => q !== p)
    const distance = (q: Point) => (other ? Math.max(12, Math.hypot(q.x - other.x, q.y - other.y)) : 1)
    const gain = other ? 0.5 : 1
    this.studio.orbit((p.x - prev.x) * gain, (p.y - prev.y) * gain, distance(p) / distance(prev))
  }

  private up = (e: PointerEvent) => {
    if (!this.pointers.has(e.pointerId)) return
    if (e.type === 'pointerup') this.move(e)
    this.pointers.delete(e.pointerId)
    this.finish()
  }

  private finish() {
    if (!this.grip) return
    this.grip = undefined
    this.studio.frozen = false
    this.actions.end()
  }

  clear = () => {
    this.finish()
    for (const id of this.pointers.keys()) {
      if (this.studio.canvas.hasPointerCapture(id)) this.studio.canvas.releasePointerCapture(id)
    }
    this.pointers.clear()
  }

  dispose() {
    this.clear()
    this.abort.abort()
  }
}
