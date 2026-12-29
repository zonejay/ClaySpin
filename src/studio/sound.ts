export function preference(key: string, fallback: boolean) {
  try {
    const saved = localStorage.getItem('clayspin:' + key)
    return saved === null ? fallback : saved === 'on'
  } catch {
    return fallback
  }
}

export function remember(key: string, value: boolean) {
  try {
    localStorage.setItem('clayspin:' + key, value ? 'on' : 'off')
  } catch {
    /* Private browsing can disable preferences while playing. */
  }
}

type Effect = 'cut' | 'open' | 'water' | 'collect'

/** Short non-musical foley, created only after a user's first gesture. */
export class WorkshopSound {
  private context?: AudioContext
  private master?: GainNode
  private motor?: GainNode
  private wet?: GainNode
  private noise?: AudioBuffer
  private filter?: BiquadFilterNode
  private last = 0
  enabled = preference('sound', true)

  unlock = () => {
    if (!this.enabled || !window.AudioContext) return
    if (this.context) {
      if (this.context.state === 'suspended') void this.context.resume().catch(() => {})
      return
    }
    try {
      const ctx = (this.context = new AudioContext())
      this.master = ctx.createGain()
      this.master.gain.value = 0.5
      this.master.connect(ctx.destination)
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
      const buffer = this.noise.getChannelData(0)
      for (let i = 0; i < buffer.length; i++) buffer[i] = Math.random() * 2 - 1
      this.motor = ctx.createGain()
      this.motor.gain.value = 0
      this.motor.connect(this.master)
      const hum = ctx.createOscillator()
      hum.type = 'sine'
      hum.frequency.value = 68
      hum.connect(this.motor)
      hum.start()
      const flutter = ctx.createOscillator()
      flutter.frequency.value = 0.93
      const vibrato = ctx.createGain()
      vibrato.gain.value = 1.7
      flutter.connect(vibrato).connect(hum.frequency)
      flutter.start()

      const source = ctx.createBufferSource()
      source.buffer = this.noise
      source.loop = true
      this.wet = ctx.createGain()
      this.wet.gain.value = 0
      this.filter = ctx.createBiquadFilter()
      this.filter.type = 'bandpass'
      this.filter.frequency.value = 400
      this.filter.Q.value = 1.6
      source.connect(this.filter).connect(this.wet).connect(this.master)
      source.start()
      document.addEventListener('visibilitychange', this.visibility)
    } catch {
      this.enabled = false
    }
  }

  toggle() {
    this.enabled = !this.enabled
    remember('sound', this.enabled)
    this.unlock()
    if (this.context)
      this.master?.gain.setTargetAtTime(this.enabled ? 0.5 : 0, this.context.currentTime, 0.02)
  }

  private visibility = () => {
    if (document.hidden) void this.context?.suspend().catch(() => {})
    else if (this.enabled) void this.context?.resume().catch(() => {})
  }

  turn(on: boolean) {
    if (this.context) this.motor?.gain.setTargetAtTime(on ? 0.035 : 0, this.context.currentTime, 0.13)
  }

  rub(distance: number, sharp = false) {
    if (!this.enabled || !this.context || !this.wet || !this.filter) return
    const now = this.context.currentTime
    const speed = Math.min(1, distance / Math.max(12, (now - this.last) * 510))
    this.last = now
    this.filter.frequency.setTargetAtTime((sharp ? 920 : 330) + speed * 510, now, 0.035)
    const a = this.wet.gain
    a.cancelScheduledValues(now)
    a.setTargetAtTime(0.045 + speed * 0.25, now, 0.014)
    a.setTargetAtTime(0, now + 0.07, 0.05)
  }

  effect(kind: Effect) {
    const ctx = this.context
    if (!this.enabled || !ctx || !this.master || !this.noise) return
    const now = ctx.currentTime
    const [from, to, volume, duration] = {
      cut: [3100, 350, 0.17, 0.33],
      open: [160, 1400, 0.32, 1.3],
      water: [1400, 310, 0.21, 0.46],
      collect: [800, 290, 0.16, 0.19],
    }[kind]
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.Q.value = kind === 'open' ? 0.55 : 2.6
    band.frequency.setValueAtTime(from, now)
    band.frequency.exponentialRampToValueAtTime(to, now + duration)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(volume, now + duration * 0.19)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    src.connect(band).connect(gain).connect(this.master)
    src.start(now)
    src.stop(now + duration)
    if (kind === 'water' || kind === 'open') {
      const pop = ctx.createOscillator()
      pop.frequency.setValueAtTime(kind === 'water' ? 410 : 160, now)
      pop.frequency.exponentialRampToValueAtTime(kind === 'water' ? 980 : 54, now + 0.14)
      const envelope = ctx.createGain()
      envelope.gain.setValueAtTime(0.055, now)
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.16)
      pop.connect(envelope).connect(this.master)
      pop.start(now)
      pop.stop(now + 0.16)
    }
  }

  dispose() {
    document.removeEventListener('visibilitychange', this.visibility)
    void this.context?.close().catch(() => {})
  }
}
