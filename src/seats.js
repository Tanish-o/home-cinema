// Works out how to balance the speakers for the people actually sitting down.
// It is an estimate from distances: the receiver's own distance to each speaker, the usual angle for that speaker, and where the seats are.
// x = left/right, y = up, z = towards the back, in metres, measured from the Audyssey microphone's first spot (the main seat).
const place = { FL: [-35, 0.62], FR: [35, 0.62], C: [0, 0.42], SL: [-100, 1.05], SR: [100, 1.05], SBL: [-145, 1.05], SBR: [145, 1.05], FHL: [-33, 2.45], FHR: [33, 2.45], TF: [45, 2.7], TM: [95, 2.7], TR: [135, 2.7] }
const usual = { FL: 3, FR: 3, C: 2.7, SL: 2.5, SR: 2.5, SBL: 1.4, SBR: 1.4, FHL: 3.5, FHR: 3.5, TRL: 2.4, TRR: 2.4 }
const EAR = 1.0
/** In a room, sound fades more slowly with distance than outdoors: about 4 dB each time the distance doubles, not 6. */
const FADE = 14
export const LIMIT = 6
export const COUNT = 4
export const heights = ['FHL', 'FHR', 'TRL', 'TRR'], sides = ['SL', 'SR', 'SBL', 'SBR'], fronts = ['FL', 'FR']
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), half = v => Math.round(v * 2) / 2

function where(id, distance, top) {
  const over = id === 'TRL' || id === 'TRR', [angle, y] = over ? [place[top][0] * (id === 'TRL' ? -1 : 1), place[top][1]] : place[id]
  const d = distance >= 0.8 && distance <= 9 ? distance : usual[id], up = y - EAR, flat = Math.sqrt(Math.max(0.25, d * d - up * up)), a = angle * Math.PI / 180
  return [Math.sin(a) * flat, up, -Math.cos(a) * flat]
}
/** Left to right as you face the screen. `mic` is where the microphone stood: 'M' for the middle, or a seat number from 0. */
export const micAt = (gap, mic) => mic === 'M' ? 0 : (mic - (COUNT - 1) / 2) * gap
export const seatsAt = (gap, mic) => Array.from({ length: COUNT }, (_, i) => (i - (COUNT - 1) / 2) * gap - micAt(gap, mic))

/** For needs[speaker][listener], finds one value per speaker that leaves the worst-off listener as close to right as possible.
 *  Only differences between speakers matter to a listener, so each one may be louder or quieter overall. */
function fairest(needs) {
  const mid = a => (Math.max(...a) + Math.min(...a)) / 2, people = needs[0].length, off = Array(people).fill(0); let out = needs.map(n => mid(n))
  for (let r = 0; r < 200; r++) {
    for (let p = 0; p < people; p++) off[p] = mid(needs.map((n, i) => out[i] - n[p]))
    out = needs.map(n => mid(n.map((v, p) => v + off[p])))
  }
  return out
}

/** speakers: [{ id, distance }] that are switched on, without the subwoofer. listeners: positions of the people, in metres left/right of the main seat. */
export function balance({ speakers, listeners, seats, top = 'TM', front = 0, height = 0 }) {
  const at = speakers.map(s => where(s.id, s.distance, top)), from = (p, x) => Math.hypot(p[0] - x, p[1], p[2])
  const loud = (p, x) => FADE * Math.log10(Math.max(0.5, from(p, x)) / from(p, 0)), later = (p, x) => from(p, x) - from(p, 0)
  const spots = listeners.length ? listeners : [0], c = speakers.findIndex(s => s.id === 'C')
  // Everything is measured against the centre speaker, so voices keep the loudness and timing they had.
  const solve = f => { const v = fairest(at.map(p => spots.map(x => f(p, x)))), zero = c < 0 ? 0 : v[c]; return v.map(n => n - zero) }
  const seat = solve(loud).map(v => clamp(half(v), -LIMIT, LIMIT)), metres = solve(later)
  const spread = (gain, x) => { const e = at.map((p, i) => gain[i] - loud(p, x)); return (Math.max(...e) - Math.min(...e)) / 2 }
  const extra = id => heights.includes(id) ? height : sides.includes(id) ? front / 2 : fronts.includes(id) ? -front / 2 : 0
  return {
    level: Object.fromEntries(speakers.map((s, i) => [s.id, clamp(half(seat[i] + extra(s.id)), -LIMIT, LIMIT)])),
    metres: Object.fromEntries(speakers.map((s, i) => [s.id, Math.round(metres[i] * 100) / 100])),
    // How far off balance each seat is, before and after, in dB either way
    before: seats.map(x => spread(at.map(() => 0), x)), after: seats.map(x => spread(seat, x))
  }
}
