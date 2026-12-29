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

  sample(dt: number) {
    if (dt <= 0) return
    if (this.reduced) {
      // Require sustained spare time before spending it on more pixels.
      this.fastFrames = Math.max(0, this.fastFrames + (dt < 0.022 ? 1 : -8))
      if (this.fastFrames >= 120) this.reset()
    } else {
      this.debt = Math.max(0, this.debt + Math.min(dt, 0.068) - 0.035)
      if (this.debt >= 0.12) this.reduced = true
    }
  }

  ratio(native: number, width: number, height: number) {
    // Keep the rim at CSS resolution through 1440×900. Large and high-DPI
    // displays can drop excess pixels without shrinking the HTML controls.
    const budget = Math.sqrt(1_300_000 / (width * height))
    return Math.min(native, Math.max(0.9, Math.min(1.15, budget)))
  }
}
