import { Mesh, OrthographicCamera, Vector2 } from 'three'
import type { Clay } from '../model/clay'
import type { Studio } from './studio'
import { Lathe } from './lathe'
import type { Backdrop } from './backdrop'

/** Composes wet clay in front of a static orthographic workbench. The
 * original canvas remains the sole input target; neither layer handles
 * clicks, changes the projection for picking, or enters a saved portrait. */
export class TurningLayer {
  private canvas = document.createElement('canvas')
  private ctx = this.canvas.getContext('2d', { willReadFrequently: true })!
  private marks?: HTMLCanvasElement
  private buffer?: ImageData
  private top = 0
  private left = 0
  private ratio = 0
  private surface = new Lathe()
  private height = 0
  private tableHeight = 0
  private transform = ''
  private table = document.createElement('canvas')
  private underlay = this.table.getContext('2d', { alpha: true })!
  private originX = 0
  private originY = 0
  private cacheScale = 1
  get active() {
    return !this.canvas.hidden
  }
  private cached = false
  constructor(
    private studio: Studio,
    private backdrop: Backdrop,
  ) {
    if (!this.ctx || !this.underlay) throw new Error('2D layers unavailable')
    for (const layer of [this.table, this.canvas]) {
      layer.setAttribute('aria-hidden', 'true')
      layer.hidden = true
      Object.assign(layer.style, {
        pointerEvents: 'none',
        transformOrigin: '0 0',
        left: '0',
        top: '0',
        willChange: 'transform',
      })
    }
    studio.canvas.after(this.table, this.canvas)
  }
  invalidate() {
    this.cached = false
  }
  hide() {
    if (this.active) {
      this.table.hidden = this.canvas.hidden = true
      this.studio.canvas.style.opacity = ''
    }
  }
  // One top-down pass of the metal shader supplies the rotating slip.
  // Its concentric cuts and lighting stay in the stationary table layer.
  private paintMarks() {
    const { renderer, canvas, bench } = this.studio
    const { disk, decals, drops } = bench
    const marks = document.createElement('canvas')
    const ctx = marks.getContext('2d')!
    const size = 640
    marks.width = marks.height = size
    const camera = new OrthographicCamera(-8.4, 8.4, 8.4, -8.4, 0.1, 20)
    camera.position.set(0, 10, 0)
    camera.up.set(0, 0, -1)
    camera.lookAt(0, 0, 0)
    renderer.setDrawingBufferSize(size, size, 1)
    decals.value = -1
    renderer.render(new Mesh(disk.geometry, disk.material), camera)
    ctx.drawImage(canvas, 0, 0)
    ctx.setTransform(size / 16.8, 0, 0, size / 16.8, size / 2, size / 2)
    ctx.fillStyle = '#fffadf'
    ctx.fillRect(-0.081, 7.65, 0.162, 0.75)
    ctx.fillStyle = '#b7754d'
    const m = drops.instanceMatrix.array
    for (let k = 0; k < m.length; k += 16) {
      ctx.beginPath()
      ctx.ellipse(
        m[k + 12],
        m[k + 14],
        Math.hypot(m[k], m[k + 2]),
        Math.hypot(m[k + 8], m[k + 10]),
        Math.atan2(m[k + 2], m[k]),
        0,
        2 * Math.PI,
      )
      ctx.fill()
    }
    return marks
  }

  // Orthographic refitting translates/scales the projection uniformly.
  // Leave a margin around the view so vertical motion exposes real wood.
  private capture() {
    const s = this.studio
    const { renderer, clay, bench } = s
    const { drops, decals } = bench
    const size = renderer.getSize(new Vector2())
    const ratio = renderer.getPixelRatio()
    const dx = Math.ceil(size.x * 0.06),
      dy = Math.ceil(size.y * 0.18)
    const w = size.x + dx * 2,
      h = size.y + dy * 2
    const camera = s.camera.clone()
    camera.setViewOffset(size.x, size.y, -dx, -dy, w, h)
    this.height = size.y
    this.tableHeight = h
    drops.visible = clay.visible = false
    try {
      this.marks ??= this.paintMarks()
      decals.value = 0
      renderer.setDrawingBufferSize(w, h, ratio)
      this.backdrop.render(renderer, camera, false)
      this.table.width = s.canvas.width
      this.table.height = s.canvas.height
      this.underlay.drawImage(s.canvas, 0, 0)
      this.table.style.width = w + 'px'
      this.table.style.height = h + 'px'
    } finally {
      renderer.setDrawingBufferSize(size.x, size.y, ratio)
      drops.visible = clay.visible = true
      decals.value = 1
    }
    const origin = s.project(0, 0)
    this.originX = origin.x + dx
    this.originY = origin.y + dy
    this.cacheScale = s.scale
    this.cached = true
  }

  private positionTable(x: number, y: number, scale: number) {
    let k = scale / this.cacheScale
    const top = y - this.originY * k
    if (!this.cached || k < 0.9 || k > 1.2 || top > 0 || top + this.tableHeight * k < this.height) {
      this.capture()
      k = 1
    }
    const transform = `translate(${x - this.originX * k}px,${y - this.originY * k}px) scale(${k})`
    if (this.transform !== transform) this.table.style.transform = this.transform = transform
  }

  draw(c: Clay) {
    const s = this.studio
    const { bench, clay, renderer, scale, pitch } = s
    const { wheel } = bench
    const ratio = renderer.getPixelRatio()
    const zoom = scale * ratio
    const base = s.project(0, 0)
    const x0 = base.x * ratio,
      y0 = base.y * ratio
    const clayRadius = this.surface.prepare(c, pitch, clay.material.uniforms.body.value)
    const radius = Math.max(8.65, clayRadius)
    const lift = zoom * (c.height * Math.cos(pitch) + clayRadius * Math.sin(pitch))
    const projected = zoom * radius * Math.sin(pitch)
    // A grip often crosses the same height boundary repeatedly. Retain
    // spare capacity until the projected bounds shrink substantially.
    let top = Math.min(
      s.canvas.height - 1,
      Math.max(0, Math.floor((y0 - Math.max(lift, projected) - 2) / 64) * 64),
    )
    const bottom = Math.ceil((y0 + projected + zoom * 0.65) / 64) * 64

    const left = Math.max(0, Math.floor((x0 - radius * zoom) / 64) * 64)
    const w = Math.min(s.canvas.width, Math.ceil(2 * (x0 - left)))
    let h = Math.min(bottom, s.canvas.height) - top
    const capacity = this.buffer?.height ?? 0
    if (h <= capacity && capacity - h <= 192 && top >= this.top && top + h <= this.top + capacity) {
      h = capacity
      top = this.top
    }
    this.positionTable(base.x, base.y, scale)
    if (
      !this.buffer ||
      this.buffer.width !== w ||
      this.buffer.height !== h ||
      this.ratio !== ratio ||
      this.left !== left
    ) {
      this.left = left
      this.ratio = ratio
      this.top = top
      if (this.canvas.width !== w) this.canvas.width = w
      if (this.canvas.height !== h) this.canvas.height = h
      Object.assign(this.canvas.style, {
        left: left / ratio + 'px',
        top: top / ratio + 'px',
        width: w / ratio + 'px',
        height: h / ratio + 'px',
      })
      this.buffer = this.ctx.createImageData(w, h)
    }
    if (top !== this.top) {
      this.top = top
      this.canvas.style.top = top / ratio + 'px'
    }
    this.buffer.data.fill(0)
    this.surface.draw(this.buffer, x0 - left, y0 - top, zoom, wheel.rotation.y)
    this.ctx.putImageData(this.buffer, 0, 0)
    this.drawWheel(zoom, x0 - left, y0 - top, pitch, wheel.rotation.y, c.radius[0])
    if (!this.active) {
      this.table.hidden = this.canvas.hidden = false
      s.canvas.style.opacity = '0'
    }
  }

  private drawWheel(scale: number, x: number, y: number, pitch: number, angle: number, foot: number) {
    const ctx = this.ctx
    const a = Math.cos(angle),
      b = Math.sin(angle),
      sy = scale * Math.sin(pitch)
    ctx.save()
    ctx.globalCompositeOperation = 'destination-over'
    ctx.setTransform(scale, 0, 0, sy, x, y)
    // Project the contact shadow with the live foot radius, including
    // changes that have not yet been committed to the Three.js mesh.
    const outer = Math.min(8.4, foot + 1.75)
    const shadow = ctx.createRadialGradient(0, 0, Math.min(foot - 0.06, outer - 0.1), 0.48, 0.08, outer)
    shadow.addColorStop(0, '#2f1006bf')
    shadow.addColorStop(0.14, '#66321b94')
    shadow.addColorStop(0.4, '#44241555')
    shadow.addColorStop(1, '#30180900')
    ctx.fillStyle = shadow
    ctx.beginPath()
    ctx.arc(0, 0, 8.4, 0, Math.PI * 2)
    ctx.fill()
    ctx.setTransform(a * scale, -sy * b, b * scale, sy * a, x, y)
    ctx.drawImage(this.marks!, -8.4, -8.4, 16.8, 16.8)
    if (a > 0) {
      const start = x + b * scale * 8.4,
        end = x + b * scale * 8.49
      const y1 = y + a * sy * 8.4,
        y2 = y + a * sy * 8.49 + scale * 0.52 * Math.cos(pitch)
      const dx = a * scale * 0.086
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.beginPath()
      ctx.moveTo(start - dx, y1)
      ctx.lineTo(start + dx, y1)
      ctx.lineTo(end + dx, y2)
      ctx.lineTo(end - dx, y2)
      ctx.fillStyle = '#fffaed'
      ctx.fill()
    }
    ctx.restore()
  }
  dispose() {
    this.hide()
    this.canvas.remove()
    this.table.remove()
  }
}
