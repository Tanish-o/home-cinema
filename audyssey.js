// Reads an Audyssey MultEQ Editor file (.ady) and keeps only the small part this app can use:
// each speaker's loudness, distance and bass handover, and a simple picture of how the room measured.
// The correction filters inside the file are not used. Only Audyssey's own app can send those to the receiver.
const handovers = [40, 60, 70, 80, 90, 100, 110, 120, 150, 180, 200, 250]
const number = v => { const n = typeof v === 'string' ? parseFloat(v) : v; return typeof n === 'number' && isFinite(n) ? n : undefined }

/** Some tools shorten 100 Hz to "10" and 110 Hz to "11". Full-range speakers ("F") have no handover. */
function handover(v) { let n = number(v); if (n === undefined) return; if (n > 0 && n <= 25) n *= 10; return handovers.includes(n) ? n : undefined }

/** In-place FFT. Length must be a power of two. */
function fft(re, im) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]] } }
  for (let len = 2; len <= n; len <<= 1) {
    const h = len >> 1, a = -2 * Math.PI / len
    for (let k = 0; k < h; k++) {
      const c = Math.cos(a * k), s = Math.sin(a * k)
      for (let i = k; i < n; i += len) { const x = re[i + h] * c - im[i + h] * s, y = re[i + h] * s + im[i + h] * c; re[i + h] = re[i] - x; im[i + h] = im[i] - y; re[i] += x; im[i] += y }
    }
  }
}

/** Loudness of each tone, averaged over the measured seats. 0 dB is this speaker's own middle, so speakers can be compared by shape. */
function curve(data, sub) {
  const N = 16384, rate = 48000, power = new Float64Array(N / 2); let seats = 0
  for (const r of Object.values(data && typeof data === 'object' ? data : {}).slice(0, 16)) {
    if (!Array.isArray(r) || r.length < 1024) continue
    const re = new Float64Array(N), im = new Float64Array(N); let sum = 0, top = 0
    for (let i = 0; i < Math.min(N, r.length); i++) { const v = number(r[i]) || 0; re[i] = v; sum += v * v; top = Math.max(top, v * v) }
    if (!sum || top / sum > 0.9999) continue // a single click is a placeholder, not a measurement
    fft(re, im); seats++
    for (let i = 0; i < N / 2; i++) power[i] += (re[i] * re[i] + im[i] * im[i]) / sum
  }
  if (!seats) return null
  const lo = sub ? 15 : 20, hi = sub ? 250 : 20000, count = 72, hz = [], db = []
  for (let i = 0; i < count; i++) {
    const f = lo * (hi / lo) ** (i / (count - 1)), a = Math.max(1, Math.floor(f / 2 ** (1 / 12) * N / rate)), b = Math.min(N / 2 - 1, Math.max(a, Math.ceil(f * 2 ** (1 / 12) * N / rate)))
    let p = 0; for (let k = a; k <= b; k++) p += power[k]
    hz.push(Math.round(f * 10) / 10); db.push(10 * Math.log10(p / (b - a + 1) + 1e-12))
  }
  const mid = db.filter((_, i) => sub ? hz[i] >= 30 && hz[i] <= 100 : hz[i] >= 500 && hz[i] <= 2000), zero = mid.reduce((x, y) => x + y, 0) / mid.length
  return { hz, db: db.map(v => Math.round((v - zero) * 10) / 10) }
}

/** Returns { title, model, speakers: { FL: { level, distance, crossover, hz, db } } }. Anything missing is left out. */
function readAudyssey(text) {
  let j; try { j = JSON.parse(text.replace(/^\uFEFF/, '')) } catch { return null }
  if (!j || !Array.isArray(j.detectedChannels)) return null
  const speakers = {}
  for (const c of j.detectedChannels.slice(0, 40)) {
    const code = String(c?.commandId || '').toUpperCase(), id = { SLA: 'SL', SRA: 'SR', SW1: 'SW', SWMIX1: 'SW' }[code] || code
    if (!/^[A-Z0-9]{1,4}$/.test(id) || speakers[id]) continue
    const own = number(c.customDistance), measured = number(c.channelReport?.distance), distance = own > 0 ? own : measured > 0 ? measured : undefined
    speakers[id] = { level: number(c.customLevel) ?? number(c.trimAdjustment), distance, crossover: id === 'SW' || c.customSpeakerType === 'L' ? undefined : handover(c.customCrossover), ...curve(c.responseData, id === 'SW') }
  }
  return Object.keys(speakers).length ? { title: String(j.title || '').slice(0, 60), model: String(j.targetModelName || '').slice(0, 60), speakers } : null
}
module.exports = { readAudyssey }
