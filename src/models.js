const S = (id, name, short, job, group, partner, tone, eq, active) => ({ id, name, short, job, group, partner, tone, eq, active, level: 'SSLEV' + id, dist: 'SSSDE' + id, cross: group && 'SSCFR' + group, sub: id === 'SW', back: id === 'SBL' || id === 'SBR' })
const front = 'Plays most of the music and the hit in gunshots, crashes and explosions.', side = 'Plays effects beside you: crowds, traffic, things flying past.'
const behind = 'Plays effects behind you.', high = 'Adds height at the front: rain, thunder, aircraft.', top = 'Plays sounds passing over your head.'
/** tone, eq and active are the positions the receiver uses for this speaker in its test sound, equaliser and "now playing" lists. */
export const speakers = [
  S('FL', 'Front Left', 'Front L', front, 'FRO', 'FR', 0, 0, 0),
  S('C', 'Centre', 'Centre', 'Plays almost all the voices. Turn it up if dialogue is hard to hear.', 'CEN', null, 1, 2, 2),
  S('FR', 'Front Right', 'Front R', front, 'FRO', 'FL', 2, 1, 1),
  S('SL', 'Surround Left', 'Surr L', side, 'SUA', 'SR', 8, 3, 4), S('SR', 'Surround Right', 'Surr R', side, 'SUA', 'SL', 4, 4, 5),
  S('SBL', 'Back Left', 'Back L', behind, 'SBK', 'SBR', 7, 5, 6), S('SBR', 'Back Right', 'Back R', behind, 'SBK', 'SBL', 5, 6, 7),
  S('FHL', 'Front Height Left', 'Height L', high, 'FRH', 'FHR', 27, 10, 9), S('FHR', 'Front Height Right', 'Height R', high, 'FRH', 'FHL', 10, 11, 10),
  // The overhead pair. TRL and TRR are only the app's own names for it: setTop() points them at the pair the receiver really uses.
  S('TRL', '', 'Top L', top, 'TPR', 'TRR'), S('TRR', '', 'Top R', top, 'TPR', 'TRL'),
  S('SW', 'Subwoofer', 'Sub', 'Plays the deep bass you feel in your chest.', null, null, 30, null, 3)
]
export const by = Object.fromEntries(speakers.map(s => [s.id, s]))
/** Where the overhead pair can be. The numbers are the receiver's own, left then right; angle is where it hangs in the 3D room. */
const tops = {
  TF: { name: 'Top Front', cross: 'TFR', tone: [25, 12], eq: [12, 13], active: [23, 24], angle: 45 },
  TM: { name: 'Top Middle', cross: 'TPM', tone: [24, 13], eq: [14, 15], active: [25, 26], angle: 95 },
  TR: { name: 'Top Rear', cross: 'TPR', tone: [22, 15], eq: [16, 17], active: [27, 28], angle: 135 }
}
export let topPair
export const topName = () => tops[topPair].name
export function setTop(t) {
  if (!tops[t]) t = 'TM'
  if (t === topPair) return false
  topPair = t; const p = tops[t]
  ;['L', 'R'].forEach((side, i) => Object.assign(by['TR' + side], { name: `${p.name} ${i ? 'Right' : 'Left'}`, short: `${p.name.replace('Middle', 'Mid')} ${side}`, level: 'SSLEV' + t + side, dist: 'SSSDE' + t + side, cross: 'SSCFR' + p.cross, tone: p.tone[i], eq: p.eq[i], active: p.active[i] }))
  setRoom(); return true
}
export const topKeys = Object.entries(tops).flatMap(([t, p]) => ['SSLEV' + t + 'L', 'SSLEV' + t + 'R', 'SSSDE' + t + 'L', 'SSSDE' + t + 'R', 'SSCFR' + p.cross])
/** Moves overhead settings saved for one position to the pair this receiver uses. Settings already saved for that pair win. */
export function fitTop(values) {
  const out = {}, own = {}
  for (const [k, v] of Object.entries(values)) {
    const m = /^(SSLEV|SSSDE)T[FMR]([LR])$/.exec(k), to = m ? m[1] + topPair + m[2] : topKeys.includes(k) ? 'SSCFR' + tops[topPair].cross : k
    if (to === k) own[k] = v; else out[to] = v
  }
  return { ...out, ...own }
}
export const walk = ['C', 'FR', 'FHR', 'SR', 'TRR', 'SBR', 'SBL', 'TRL', 'SL', 'FHL', 'FL', 'SW']
export const crossovers = [40, 60, 70, 80, 90, 100, 110, 120, 150, 180, 200, 250]
export const eqBands = ['63Hz', '125Hz', '250Hz', '500Hz', '1kHz', '2kHz', '4kHz', '8kHz', '16kHz']
/** Where your head is in the 3D room. x = left/right, y = up, z = towards the back, in metres. */
export const seat = [0, 1.0, -0.3]
const at = (s, angle, base, centre, fallback) => {
  const d = room.speakers[s]?.distance ?? fallback, up = centre - seat[1], h = Math.sqrt(Math.max(0.25, d * d - up * up)), a = angle * Math.PI / 180
  return [seat[0] + Math.sin(a) * h, base, seat[2] - Math.cos(a) * h]
}
/** The measured distances for this home, once known. Until then the usual places are used. */
export let room = { speakers: {} }, positions
export function setRoom(r) {
  if (r) room = r
  positions = {
  FL: at('FL', -35, 0, 0.62, 3), FR: at('FR', 35, 0, 0.62, 3), C: at('C', 0, 0.30, 0.42, 2.7), SW: [-1.0, 0, -2.75],
  SL: at('SL', -100, 1.05, 1.05, 2.5), SR: at('SR', 100, 1.05, 1.05, 2.5), SBL: at('SBL', -145, 1.05, 1.05, 1.4), SBR: at('SBR', 145, 1.05, 1.05, 1.4),
  FHL: at('FHL', -33, 2.45, 2.45, 3.5), FHR: at('FHR', 33, 2.45, 2.45, 3.5), TRL: at('TRL', -tops[topPair].angle, 2.7, 2.7, 2.4), TRR: at('TRR', tops[topPair].angle, 2.7, 2.7, 2.4)
}
}
setTop('TM')

// Splits receiver messages such as "SSLEVFL 535" into a key and a value, and back again.
const glued = ['PSMULTEQ:', 'PSCINEMA EQ.', 'VSMONI', 'SPPR', 'MVMAX', 'MV', 'MU', 'PW', 'ZM', 'SI', 'MS', 'ECO', 'SLP']
const noSpace = new Set(['PSMULTEQ:', 'PSCINEMA EQ.', 'VSMONI', 'MV', 'MU', 'PW', 'ZM', 'SI', 'MS', 'ECO', 'SLP'])
export function parse(line) {
  const l = line.trim()
  if (l.length <= 2 || l.endsWith(' END') || /^(Z2|MSSMART|MSQUICK)/.test(l)) return null
  if (l.startsWith('PSTONE CTRL')) return ['PSTONE CTRL', l.slice(11).trim()]
  for (const p of glued) if (l.startsWith(p)) return [p, l.slice(p.length).trim()]
  const i = l.indexOf(' ')
  return i < 0 ? null : [l.slice(0, i), l.slice(i + 1).trim()]
}
export const command = (k, v) => noSpace.has(k) ? k + v : k + ' ' + v
export function query(k) {
  for (const g of ['SSLEV', 'SSCFR', 'SSSDE']) if (k.startsWith(g)) return g + ' ?'
  return ['MV', 'MU', 'PW', 'ZM', 'SI', 'MS', 'ECO', 'SLP'].includes(k) ? k + '?' : k + ' ?'
}
/** "535" is 53.5, "53" is 53, "05" is 5. */
export function number(s) { if (!s || !/^\d+$/.test(s)) return null; return s.length === 3 ? +s / 10 : +s }
export function encode(v) { const h = Math.round(v * 2) / 2; return Number.isInteger(h) ? String(h).padStart(2, '0') : String(Math.round(h * 10)).padStart(3, '0') }
