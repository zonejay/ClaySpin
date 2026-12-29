// Use accumulated frame time so 60/30 Hz displays, isolated long frames
// and alternating fast/slow frames all give a stable decision.
export class MotionQuality {
  reduced = false
  private debt = 0
  private fastFrames = 0

  reset() {
    this.reduced = false
    this.debt = this.fastFrames = 0
  }

  sample(dt: number, desktopPreview = false) {
    if (dt <= 0) return
    if (this.reduced) {
      // Require sustained spare time before spending it on more pixels.
      this.fastFrames = Math.max(0, this.fastFrames + (dt < 0.022 ? 1 : -8))
      if (this.fastFrames >= 120) this.reset()
    } else {
      // Aim higher when a dedicated wet-clay preview is available. Leave
      // room for shader warmup before switching a capable GPU to software.
      const budget = desktopPreview ? 0.022 : 0.035
      this.debt = Math.max(0, this.debt + Math.min(dt, 0.068) - budget)
      if (this.debt >= (desktopPreview ? 0.19 : 0.12)) this.reduced = true
    }
  }

  ratio(native: number, width: number, height: number) {
    // Keep the rim at CSS resolution through 1440×900. Large and high-DPI
    // displays can drop excess pixels without shrinking the HTML controls.
    const budget = Math.sqrt(1_300_000 / (width * height))
    return Math.min(native, Math.max(0.9, Math.min(1.15, budget)))
  }
}
