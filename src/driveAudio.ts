// Ultra-lightweight Web Audio synthesizer for E233 VVVF traction inverter,
// rail joint clack, JR door chime, and air horn (0 external audio files).
export class DriveAudio {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private motorOsc1: OscillatorNode | null = null
  private motorOsc2: OscillatorNode | null = null
  private motorGain: GainNode | null = null
  private rumbleGain: GainNode | null = null
  private muted = false
  private lastJoint = 0

  start() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      return
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    const ctx = new AC()
    this.ctx = ctx

    const master = ctx.createGain()
    master.gain.value = this.muted ? 0 : 0.28
    master.connect(ctx.destination)
    this.master = master

    // VVVF inverter dual harmonic oscillators
    const motorGain = ctx.createGain()
    motorGain.gain.value = 0
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 480
    filter.Q.value = 2.2
    motorGain.connect(filter)
    filter.connect(master)
    this.motorGain = motorGain

    const osc1 = ctx.createOscillator()
    osc1.type = 'sawtooth'
    osc1.frequency.value = 120
    osc1.connect(motorGain)
    osc1.start()
    this.motorOsc1 = osc1

    const osc2 = ctx.createOscillator()
    osc2.type = 'triangle'
    osc2.frequency.value = 240
    osc2.connect(motorGain)
    osc2.start()
    this.motorOsc2 = osc2

    // Filtered noise for wheel-on-rail rolling rumble
    const len = ctx.sampleRate * 2
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const ch = buf.getChannelData(0)
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1
    const noise = ctx.createBufferSource()
    noise.buffer = buf
    noise.loop = true
    const lowpass = ctx.createBiquadFilter()
    lowpass.type = 'lowpass'
    lowpass.frequency.value = 180
    const rumbleGain = ctx.createGain()
    rumbleGain.gain.value = 0
    noise.connect(lowpass)
    lowpass.connect(rumbleGain)
    rumbleGain.connect(master)
    noise.start()
    this.rumbleGain = rumbleGain
  }

  toggleMute(): boolean {
    this.muted = !this.muted
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.28, this.ctx.currentTime, 0.04)
    }
    return this.muted
  }

  update(speedKmh: number, notch: number, distanceM: number) {
    if (!this.ctx || !this.motorGain || !this.motorOsc1 || !this.motorOsc2 || !this.rumbleGain) return
    const now = this.ctx.currentTime
    const speedRatio = Math.min(1, speedKmh / 100)
    const active = notch !== 0 && speedKmh > 0.4
    const targetMotor = active ? Math.min(0.18, 0.04 + Math.abs(notch) * 0.025) * (0.35 + speedRatio * 0.65) : 0
    // E233 IGBT-VVVF pitch sweep
    const baseFreq = 95 + speedKmh * 6.8 + (notch > 0 ? 18 : -10)
    this.motorOsc1.frequency.setTargetAtTime(Math.max(70, baseFreq), now, 0.06)
    this.motorOsc2.frequency.setTargetAtTime(Math.max(140, baseFreq * 1.98), now, 0.06)
    this.motorGain.gain.setTargetAtTime(targetMotor, now, 0.08)

    // Rolling rumble scales with speed
    this.rumbleGain.gain.setTargetAtTime(speedRatio * 0.22, now, 0.08)

    // Rail joint double-clack every 25 meters
    const joint = Math.floor(distanceM / 25)
    if (joint !== this.lastJoint && speedKmh > 6) {
      this.lastJoint = joint
      this.playClack(speedRatio)
    }
  }

  private playClack(intensity: number) {
    if (!this.ctx || !this.master || this.muted) return
    const now = this.ctx.currentTime
    for (const offset of [0, 0.11]) {
      const osc = this.ctx.createOscillator()
      const g = this.ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(115, now + offset)
      osc.frequency.exponentialRampToValueAtTime(38, now + offset + 0.05)
      g.gain.setValueAtTime(0.14 * intensity, now + offset)
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.06)
      osc.connect(g)
      g.connect(this.master)
      osc.start(now + offset)
      osc.stop(now + offset + 0.07)
    }
  }

  playDoorChime(closing: boolean) {
    if (!this.ctx || !this.master || this.muted) return
    const now = this.ctx.currentTime
    const notes = closing ? [880, 659.25, 880, 659.25] : [659.25, 880]
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator()
      const g = this.ctx!.createGain()
      osc.type = 'sine'
      const t = now + i * 0.22
      osc.frequency.setValueAtTime(freq, t)
      g.gain.setValueAtTime(0.001, t)
      g.gain.linearRampToValueAtTime(0.18, t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.2)
      osc.connect(g)
      g.connect(this.master!)
      osc.start(t)
      osc.stop(t + 0.21)
    })
  }

  playHorn() {
    if (!this.ctx || !this.master || this.muted) return
    const now = this.ctx.currentTime
    for (const freq of [392, 493.88]) {
      const osc = this.ctx.createOscillator()
      const g = this.ctx.createGain()
      osc.type = 'sawtooth'
      const lp = this.ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 1100
      osc.frequency.setValueAtTime(freq, now)
      g.gain.setValueAtTime(0.001, now)
      g.gain.linearRampToValueAtTime(0.14, now + 0.05)
      g.gain.setValueAtTime(0.14, now + 0.35)
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.55)
      osc.connect(lp)
      lp.connect(g)
      g.connect(this.master)
      osc.start(now)
      osc.stop(now + 0.58)
    }
  }

  dispose() {
    if (this.ctx) {
      void this.ctx.close()
      this.ctx = null
    }
  }
}
