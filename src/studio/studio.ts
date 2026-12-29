import { TurningLayer } from './turning'
import { Backdrop } from './backdrop'
import { MotionQuality } from './quality'
import { VesselPicker } from './pick'
import { Display } from './display'
import { StillLife } from './stillLife'
import type { OrderId } from '../game/orders'
import { GlazeMap } from './paint'
import { TrimEffects } from './effects'
import {
  DirectionalLight,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  OrthographicCamera,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { clamp, mix, type Clay } from '../model/clay'
import { VesselGeometry } from '../model/vessel'
import { makeBench } from './bench'
import { ClayMaterial, grainField } from './material'

export interface Point {
  x: number
  y: number
}
export interface Projection extends Point {
  scale: number
  pitch: number
}
export type View = 'front' | 'top' | 'home'
const PITCH = 0.397

export class Studio {
  readonly renderer: WebGLRenderer
  readonly scene = new Scene()
  readonly decoration = new StillLife()
  readonly glaze = new GlazeMap()
  readonly effects = new TrimEffects(this.scene)
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 250)
  readonly grain = grainField()
  readonly bench = makeBench(this.scene, this.grain)
  readonly clay = new Mesh(new VesselGeometry(innerWidth < 650 ? 96 : 144), new ClayMaterial(this.grain))
  readonly replica = new Display(this.grain, this.clay.material)
  private backdrop: Backdrop
  private oakVersion = -1
  private ray = new Raycaster()
  private picker = new VesselPicker()
  private pointer = new Vector2()
  private center = 2.2
  private span = 20.6
  private frame = 0
  private last = 0
  private readonly resize: ResizeObserver
  private dirty = true
  private width = 1
  private height = 1
  private focus = 2.2
  private subjectHeight = 4
  private fit = 20.6
  private minWidth = 13.8
  private diameter = 0
  private turning?: TurningLayer
  private previewFailed = false
  private cameraMoved = true
  private effectsActive = false
  private quality = new MotionQuality()
  private lightweight = false
  private displayed?: Clay
  private pendingClay?: Clay
  private touchViewport = false
  private nativeRatio = 1
  private zoom = 1
  pitch = PITCH
  spinning = true
  private speed = 1.18
  frozen = false
  onFrame?: (time: number, dt: number) => void
  get scale() {
    return (this.height * this.zoom) / this.span
  }

  constructor(
    readonly canvas: HTMLCanvasElement,
    initial: Clay,
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: true })
    const key = new DirectionalLight(0xffe3bb, 2.2)
    key.position.set(-8, 10, 4)
    const bounce = new DirectionalLight(0xffe7d7, 1.3)
    bounce.position.set(3, 4, -7)
    this.scene.add(new HemisphereLight(0xfff6e9, 0xbb8263, 1.38), key, bounce)
    this.bench.wheel.add(this.clay, this.decoration)
    this.bench.props.add(this.replica)
    const { fixed, board, fascia, props, plinth } = this.bench
    this.backdrop = new Backdrop(this.scene, [fixed, board, fascia, props, plinth])
    this.clay.material.uniforms.glaze.value = this.glaze
    this.display(initial)
    this.fitClay(initial, true)
    this.resize = new ResizeObserver(() => this.layout())
    this.resize.observe(canvas)
    this.layout()
    canvas.addEventListener('webglcontextrestored', this.invalidateBackdrop)
    document.addEventListener('visibilitychange', this.visibility)
    this.visibility()
  }

  // Keep input sampling independent from mesh upload. Only the last shape
  // can be shown in a frame, but a committed shape always applies immediately.
  preview(c: Clay) {
    this.pendingClay = c
    this.dirty = true
  }

  display(c: Clay) {
    this.pendingClay = undefined
    if (this.displayed === c) {
      this.dirty = true
      return
    }
    this.displayed = c
    this.clay.geometry.update(c)
    this.clay.material.update(c)
    this.bench.radius.value = c.radius[0]
    this.dirty = true
  }

  present(c: Clay, mode: 'kiln' | 'admire' | 'wheel', orderId: OrderId) {
    this.invalidateBackdrop()
    const { metal, fixed, plinth, board, stand } = this.bench
    const kiln = mode === 'kiln',
      finished = mode === 'admire'
    metal.visible = fixed.visible = !kiln && !finished
    board.visible = this.bench.props.visible = this.bench.fascia.visible = !kiln
    plinth.visible = finished
    plinth.scale.x = plinth.scale.z = Math.max(1, (c.radius[0] + 1.7) / 6.2)
    stand.value = finished ? plinth.scale.x * 6.2 : 8.6
    this.clay.material.uniforms.fired.value = finished ? 1 : 0
    this.clay.material.uniforms.glow.value = kiln ? 0 : -1
    if (!finished) this.decoration.dispose()
    this.speed = finished ? 0.23 : kiln ? 0 : 1.18
    this.fitClay(c)
    if (finished || kiln) this.fit = Math.max(15.9, c.height * 1.75, Math.max(...c.radius) * 2.55)
    if (finished) {
      this.pitch = orderId === 'bowl' ? 0.83 : orderId === 'cup' ? 0.47 : PITCH
      this.decoration.rotation.y = -this.bench.wheel.rotation.y
      this.updateCamera()
    }
    if (finished && this.decoration.arrange(orderId, c) && orderId === 'vase') {
      this.focus += 2.1
      this.subjectHeight += 5.9
      this.fit = Math.max(this.fit, this.subjectHeight * 1.62)
    }
    this.dirty = true
  }

  fitClay(c: Clay, instant = false, targetHeight = 0, targetWidth = 0) {
    const height = Math.max(c.height, targetHeight)
    this.diameter = 2 * Math.max(...c.radius)
    this.subjectHeight = height
    this.focus = height * 0.5
    this.minWidth = Math.max(13.8, targetWidth * 1.24, Math.max(...c.radius) * 2.65)
    this.fit = Math.max(20.6, height * 1.75)
    if (instant) {
      this.span = this.fit
      this.center = this.focus
    }
    this.dirty = true
  }

  private get framing() {
    const narrow = this.width <= 1110 && this.width <= this.height
    const gap = Math.min(438, this.height * 0.64)
    const clearWidth = narrow ? this.width : this.width - (this.width < 1000 ? 220 : 300)
    const clearHeight = narrow ? this.height - gap : this.height * 0.74
    const extent = this.subjectHeight * Math.cos(this.pitch) + this.diameter * Math.sin(this.pitch)
    return Math.max(
      this.fit,
      (this.minWidth * this.height) / this.width,
      (this.diameter * this.height) / clearWidth,
      (extent * this.height) / clearHeight,
      narrow ? ((this.subjectHeight + 2.9) * this.height) / (this.height - gap) : 0,
    )
  }

  private layout() {
    this.width = Math.max(1, this.canvas.clientWidth)
    this.height = Math.max(1, this.canvas.clientHeight)
    this.touchViewport = this.width < 960 && matchMedia('(pointer: coarse)').matches
    this.nativeRatio = Math.min(devicePixelRatio, this.width < 650 ? 1.6 : 1.8)
    this.quality.reset()
    this.renderer.setPixelRatio(this.nativeRatio)
    this.span = this.framing
    this.renderer.setSize(this.width, this.height, false)
    this.updateCamera()
  }

  private updateCamera(fitting = false) {
    if (fitting) this.backdrop.invalidate()
    else this.invalidateBackdrop()
    const halfH = this.height / this.scale / 2
    const halfW = this.width / this.scale / 2
    const eye = this.clay.material.uniforms.eye.value as Vector3
    eye.set(0, Math.sin(this.pitch), Math.cos(this.pitch))
    this.camera.position.copy(eye).multiplyScalar(80)
    this.camera.position.y += this.center
    this.camera.lookAt(0, this.center, 0)
    Object.assign(this.camera, { left: -halfW, right: halfW, top: halfH, bottom: -halfH })
    const horizon = Math.round(this.project(0, -2.75, -22.5).y)
    this.canvas.parentElement?.style.setProperty('--horizon', horizon + 'px')
    this.camera.updateProjectionMatrix()
    this.camera.updateMatrixWorld()
    this.dirty = true
  }

  view(view: View) {
    this.pitch = view === 'home' ? PITCH : view === 'front' ? 0.012 : 1.54
    this.zoom = 1
    this.updateCamera()
  }

  orbit(dx: number, dy: number, factor = 1) {
    this.bench.wheel.rotation.y += dx * 0.009
    const pitch = clamp(this.pitch + dy * 0.006, 0.012, 1.54)
    const zoom = clamp(this.zoom * factor, 0.63, 2.65)
    // Horizontal rotation moves the wheel alone, even with the motor off.
    if (pitch === this.pitch && zoom === this.zoom) return this.invalidate()
    this.pitch = pitch
    this.zoom = zoom
    this.updateCamera()
  }

  project(x: number, y: number, z = 0) {
    return {
      x: this.width / 2 + x * this.scale,
      y: this.height / 2 - ((y - this.center) * Math.cos(this.pitch) - z * Math.sin(this.pitch)) * this.scale,
    }
  }

  pick(p: Point) {
    this.clay.updateWorldMatrix(true, false)
    this.pointer.set((2 * p.x) / this.width - 1, 1 - (2 * p.y) / this.height)
    this.ray.setFromCamera(this.pointer, this.camera)
    return this.picker.first(this.clay, this.ray)
  }

  private visibility = () => {
    cancelAnimationFrame(this.frame)
    this.last = 0
    if (!document.hidden) this.frame = requestAnimationFrame(this.tick)
  }

  private get supportsTurning() {
    const { dry, painted } = this.clay.material.uniforms
    return (
      !this.previewFailed &&
      (this.width >= 960 || this.touchViewport) &&
      this.bench.metal.visible &&
      dry.value === 0 &&
      painted.value === 0
    )
  }

  private get canPreview() {
    return !this.cameraMoved && !this.effectsActive && this.supportsTurning
  }

  private tick = (time: number) => {
    const dt = Math.min(0.3, (time - (this.last || time)) / 1000)
    const working = this.bench.metal.visible
    // The fast layer's own timings cannot tell us that WebGL recovered.
    // Allow another trial on resize or when returning to the regular scene.
    if (working && (this.spinning || this.frozen)) {
      if (!this.turning?.active)
        this.quality.sample(dt, this.supportsTurning, this.touchViewport && this.frozen)
      else if (this.touchViewport) this.quality.sampleTouchPreview(dt, this.frozen)
    }
    const desired = this.framing
    const fitting = !this.frozen && (this.center !== this.focus || this.span !== desired)
    // A pull on a paused wheel still animates the camera on release. Keep
    // the touch preview through that move, then draw one full WebGL frame.
    const lightweight =
      working &&
      this.quality.reduced &&
      (this.frozen || this.spinning || (this.touchViewport && fitting && this.canPreview))
    if (lightweight !== this.lightweight) {
      this.lightweight = lightweight
      this.dirty = true
    }
    const ratio = lightweight
      ? this.quality.ratio(this.nativeRatio, this.width, this.height, this.touchViewport && this.canPreview)
      : this.nativeRatio
    if (this.renderer.getPixelRatio() !== ratio) {
      this.renderer.setPixelRatio(ratio)
      this.dirty = true
    }
    this.last = time
    if (fitting) {
      // A subpixel tail kept invalidating the table long after the wheel
      // looked steady. End the transition exactly on the fitted camera.
      const error = Math.abs(this.center - this.focus) + Math.abs(this.span - desired) / 2
      const t = error * this.scale < 0.45 ? 1 : 1 - Math.exp(-dt * 11)
      this.span = mix(this.span, desired, t)
      this.center = mix(this.center, this.focus, t)
      this.updateCamera(true)
    }
    if (this.spinning && this.speed > 0) {
      this.bench.wheel.rotation.y += dt * this.speed
      this.dirty = true
    }
    this.onFrame?.(time, dt)
    this.effectsActive = this.effects.update(dt)
    if (this.effectsActive) this.dirty = true
    if (this.dirty || this.oakVersion !== this.bench.oak.version) this.render()
    this.frame = requestAnimationFrame(this.tick)
  }

  render() {
    if (this.oakVersion !== this.bench.oak.version) {
      this.oakVersion = this.bench.oak.version
      this.invalidateBackdrop()
    }
    const wet = this.pendingClay ?? this.displayed
    if (wet && this.lightweight && this.canPreview) {
      try {
        this.turning ??= new TurningLayer(this, this.backdrop)
        this.turning.draw(wet)
        this.dirty = false
        return
      } catch (error) {
        // Canvas2D can be unavailable even with a working WebGL context.
        this.turning?.dispose()
        this.turning = undefined
        this.previewFailed = true
        console.warn('Falling back to WebGL for wet clay', error)
      }
    }
    if (this.pendingClay) this.display(this.pendingClay)
    this.cameraMoved = false
    this.turning?.hide()
    // Use a light index only for this draw. Input, painting, portraits and
    // STL exports continue to access the exact same full-resolution mesh.
    const surface: Mesh = this.clay
    const full = this.clay.geometry
    if (this.lightweight) surface.geometry = full.motionSurface()
    try {
      this.backdrop.render(this.renderer, this.camera, this.speed > 0)
    } finally {
      surface.geometry = full
    }
    this.dirty = false
  }

  invalidateBackdrop = () => {
    this.backdrop.invalidate()
    this.cameraMoved = true
    this.turning?.invalidate()
    this.dirty = true
  }

  invalidate() {
    this.dirty = true
  }

  dispose() {
    this.resize.disconnect()
    cancelAnimationFrame(this.frame)
    this.canvas.removeEventListener('webglcontextrestored', this.invalidateBackdrop)
    document.removeEventListener('visibilitychange', this.visibility)
    this.scene.traverse((obj) => {
      if (obj instanceof Mesh) {
        obj.geometry.dispose()
        if (obj instanceof InstancedMesh) obj.dispose()
        obj.material.dispose()
      }
    })
    this.grain.dispose()
    this.glaze.dispose()
    this.replica.dispose()
    this.turning?.dispose()
    this.backdrop.dispose()
    this.bench.oak.dispose()
    this.renderer.dispose()
  }
}
