// At most one step down in the touch preview until the viewport changes
// or the regular renderer has enough headroom for a fresh trial.
const PREVIEW_DEBT = 0.14
// During a sustained touch stroke, catch missed frames even when WebGL
// still makes 48–55 Hz. Leave room for jitter and an occasional missed vsync.
const TOUCH_FRAME = 1 / 56

// Use accumulated frame time so 60/30 Hz displays, isolated long frames
// and alternating fast/slow frames all give a stable decision.
export class MotionQuality {
  reduced = false
  private debt = 0
  private fastFrames = 0
  private previewDebt = 0

  reset() {
    this.reduced = false
    this.debt = this.fastFrames = this.previewDebt = 0
  }

  sample(dt: number, wetPreview = false, touchDrag = false) {
    if (dt <= 0) return
    if (this.reduced) {
      // Require sustained spare time before spending it on more pixels.
      this.fastFrames = Math.max(0, this.fastFrames + (dt < 0.022 ? 1 : -8))
      if (this.fastFrames >= 120) this.reset()
    } else {
      // Aim higher when a dedicated wet-clay preview is available. Leave
      // room for shader warmup before switching a capable GPU to software.
      const budget = !wetPreview ? 0.035 : touchDrag ? TOUCH_FRAME : 0.022
      this.debt = Math.max(0, this.debt + Math.min(dt, 0.068) - budget)
      if (this.debt >= (wetPreview ? 0.19 : 0.12)) this.reduced = true
    }
  }

  sampleTouchPreview(dt: number, dragging = false) {
    // A single capture, tab switch or first audio unlock can take several
    // frames. Limit its weight and let normal frames pay it back.
    if (dt <= 0 || this.previewDebt >= PREVIEW_DEBT) return
    const budget = dragging ? TOUCH_FRAME : 0.019
    this.previewDebt = Math.max(0, this.previewDebt + Math.min(dt, 0.05) - budget)
  }

  ratio(native: number, width: number, height: number, touchPreview = false) {
    // Small touch screens can afford the full phone resolution for the
    // layered preview. Keep the existing pixel budget and fallback floor.
    const limit = touchPreview && this.previewDebt < PREVIEW_DEBT ? 1.6 : 1.15
    const budget = Math.sqrt(1_300_000 / (width * height))
    return Math.min(native, Math.max(0.9, Math.min(limit, budget)))
  }
}
