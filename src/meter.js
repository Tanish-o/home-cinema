/** Listens to the room through this computer's microphone. Nothing is recorded or stored: only the loudness of each tone is kept. */
export const COUNT = 48
class Meter {
  running = false; denied = false; missing = false; bands = new Float32Array(COUNT); peaks = new Float32Array(COUNT); history = Array(160).fill(0); bass = 0; mids = 0
  async start(changed) {
    if (this.running || this.starting) return
    this.starting = true; this.denied = this.missing = false
    try {
      if (!await window.hc.mic()) { this.denied = true; return }
      // Switch off the clean-up meant for calls, so the room is heard as it is.
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
      this.ctx = new AudioContext(); const a = this.an = this.ctx.createAnalyser(); a.fftSize = 4096; a.smoothingTimeConstant = 0
      this.ctx.createMediaStreamSource(this.stream).connect(a); this.freq = new Float32Array(a.frequencyBinCount); this.wave = new Float32Array(2048); this.running = true
      this.timer = setInterval(() => this.#take(), 33)
    } catch (e) { if (e.name === 'NotFoundError') this.missing = true; else this.denied = true }
    finally { this.starting = false; changed() }
  }
  stop() { clearInterval(this.timer); this.stream?.getTracks().forEach(t => t.stop()); this.ctx?.close(); this.running = false; this.bass = this.mids = 0; this.bands.fill(0); this.peaks.fill(0) }
  #take() {
    this.an.getFloatFrequencyData(this.freq); this.an.getFloatTimeDomainData(this.wave)
    const hz = this.ctx.sampleRate / this.an.fftSize, n = this.freq.length
    for (let k = 0; k < COUNT; k++) {
      const a = Math.max(1, Math.floor(25 * 640 ** (k / COUNT) / hz)), b = Math.min(n - 1, Math.max(a, Math.floor(25 * 640 ** ((k + 1) / COUNT) / hz))); let m = -200
      for (let i = a; i <= b; i++) if (this.freq[i] > m) m = this.freq[i]
      // Higher tones carry less energy, so lift them a little to make the picture easier to read.
      const v = Math.min(1, Math.max(0, (m + k * 0.45 + 95) / 62)), old = this.bands[k]
      this.bands[k] = v > old ? v * 0.75 + old * 0.25 : old * 0.82 + v * 0.18; this.peaks[k] = Math.max(this.bands[k], this.peaks[k] - 0.012)
    }
    let e = 0; for (const x of this.wave) e += x * x
    const dB = 20 * Math.log10(Math.sqrt(e / this.wave.length) + 1e-7); this.history.shift(); this.history.push(Math.min(1, Math.max(0, (dB + 70) / 60)))
    this.bass = Math.max(...this.bands.subarray(0, 14)); this.mids = this.bands.subarray(16, 40).reduce((a, b) => a + b, 0) / 24
  }
}
export const meter = new Meter()
