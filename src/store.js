import { speakers, by, parse, command, query, number, encode, setRoom, eqBands, setTop, topPair, topKeys, topName, fitTop } from './models.js'
import { merge, offer, key, firstTime } from './merge.js'
import { balance, seatsAt, micAt } from './seats.js'
import originals from './originals.json'
const library = originals.filter(p => p.builtIn)
const hc = window.hc
const sleep = ms => new Promise(r => setTimeout(r, ms))
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const perPreset = ['SSLEV', 'SSCFR', 'SSSDE', 'SSLFL', 'PSMULTEQ:', 'PSDYN', 'PSREFLEV', 'PSLFC', 'PSCNTAMT', 'PSGEQ']
const isPerPreset = k => perPreset.some(p => k.startsWith(p))
const startup = ['PW?', 'SPPR ?', 'MV?', 'MU?', 'SI?', 'MS?', 'SSFUN ?', 'SSLEV ?', 'SSCFR ?', 'SSSDE ?', 'SSLFL ?', 'PSMULTEQ: ?', 'PSDYNEQ ?', 'PSREFLEV ?', 'PSDYNVOL ?', 'PSLFC ?', 'PSCNTAMT ?', 'PSDEH ?', 'PSLOM ?', 'PSCINEMA EQ. ?', 'PSDRC ?', 'PSLFE ?', 'PSTONE CTRL ?', 'PSBAS ?', 'PSTRE ?',
  'PSSWR ?', 'PSGEQ ?', 'PSCES ?', 'PSSPV ?', 'PSDELAY ?', 'ECO?', 'SLP?', 'VSMONI ?', 'SYSDA ?', 'SYSMI ?', 'OPINFASP ?', 'OPSMLALL ?', 'CV?']
/** Asked again and again, a few at a time: the receiver announces the volume to every app, but not most other settings another person changes. */
const watched = ['SSLEV ?', 'PSTONE CTRL ?', 'PSBAS ?', 'PSTRE ?', 'MS?', 'PSMULTEQ: ?', 'PSGEQ ?', 'PSDYNVOL ?', 'SSSDE ?', 'PSDYNEQ ?', 'PSREFLEV ?', 'PSDEH ?', 'SPPR ?', 'SSCFR ?', 'SSLFL ?', 'PSDRC ?', 'SI?', 'PSLFC ?', 'PSCNTAMT ?', 'PSLOM ?', 'MU?', 'PSCINEMA EQ. ?', 'PSLFE ?', 'PSSWR ?', 'MV?', 'PSDELAY ?', 'ECO?', 'SLP?']
/** Listening styles a preset may store. Auto plays music from two channels in stereo, and the receiver then calls it Stereo. */
const plainModes = ['STEREO', 'AUTO']
const snapshotKeys = () => [...speakers.flatMap(s => [s.level, s.dist]), ...new Set(speakers.map(s => s.cross).filter(Boolean)),
  'SSLFL', 'PSMULTEQ:', 'PSDYNEQ', 'PSREFLEV', 'PSDYNVOL', 'PSLFC', 'PSCNTAMT', 'PSGEQ', 'PSDEH', 'PSLOM', 'PSCINEMA EQ.', 'PSDRC', 'PSLFE', 'PSTONE CTRL', 'PSBAS', 'PSTRE']
const tag = (t, x) => (new RegExp(`<${t}(?: [^>]*)?>([^<]*)</${t}>`).exec(x) || [])[1]
const layout = (x, i, part) => { const a = x.indexOf(`<Item index="${i}"`); if (a < 0) return; const it = x.slice(a).split('</Item>')[0], c = it.indexOf('<' + part); return c < 0 ? undefined : tag('Value', it.slice(c)) }
const curve = v => ({ AUDYSSEY: 'Warm', FLAT: 'Crisp', 'BYP.LR': 'Fronts untouched' })[v] || 'Off'
const reason = e => String(e?.message || e).replace(/^Error invoking remote method '[^']*': (Error: )?/, '')
export const lockedText = 'Preset 2 is protected. Unlock it at the top to change it.'
const offText = 'Not connected to the receiver yet.'

/** Keeps only settings the app knows, with sensible values, whatever a file or another computer sends. */
function cleanPreset(d, id) {
  const vals = d?.tuning?.values; if (!vals || typeof vals !== 'object' || typeof d.name !== 'string') return null
  const allowed = new Set([...snapshotKeys(), ...topKeys])
  const values = Object.fromEntries(Object.entries(vals).filter(([k, v]) => allowed.has(k) && typeof v === 'string' && /^[A-Z0-9.]{1,9}$/.test(v) && (!k.startsWith('SSLEV') || (number(v) >= 38 && number(v) <= 62))))
  if (!Object.keys(values).length) return null
  const eq = d.tuning.eq && Object.fromEntries(Object.entries(d.tuning.eq).filter(([k, c]) => by[k] && Array.isArray(c) && c.length === 9 && c.every(n => typeof n === 'number' && n >= -20 && n <= 6)))
  return { id, name: d.name.slice(0, 60), icon: String(d.icon || 'star.fill').slice(0, 60), note: String(d.note || '').slice(0, 120), created: +d.created || 0, builtIn: false, tuning: { values, ...(eq && Object.keys(eq).length ? { eq } : {}), ...(plainModes.includes(d.tuning.mode) ? { mode: d.tuning.mode } : {}) } }
}
function cleanRoom(d) {
  const sp = d?.room?.speakers; if (!sp || typeof sp !== 'object') return null
  const num = n => typeof n === 'number' && isFinite(n), list = a => Array.isArray(a) && a.length < 500 && a.every(num), out = {}
  for (const [k, e] of Object.entries(sp)) if (by[k] && num(e?.distance) && num(e.level) && list(e.hz) && list(e.db) && e.hz.length === e.db.length) out[k] = { distance: e.distance, level: e.level, crossover: num(e.crossover) ? e.crossover : undefined, hz: e.hz, db: e.db }
  return { room: { speakers: out } }
}

class Store {
  raw = {}; inputNames = {}; modeNames = new Set(); connected = false; everConnected = false
  video = { resolution: '–', hdr: '–', depth: '–' }; log = []; eq = {}; testing = null; backs = false
  ready = false; roomData = null; roomKey = 0; undoStack = []; compareHold = null; presets = []; selected = null; toast = null; busy = null; update = null; eqSwitching = false; audyssey = null
  prefs = { host: 'Marantz-CINEMA-50.local', linkPairs: true, protect2: true, cap: 75, tab: 'theatre', share: true, seen: [], seats: {}, modeBefore: {}, lent: null, used: null, usedOn: null, usedAt: null, edits: {}, defaults: {}, room4: { gap: 0.9, mic: 'M' } }
  #subs = new Set(); #pending = {}; #verify = {}; #eqWant = new Map(); #eqBusy = false; #seatTimer; #last = { label: '', at: 0 }; #lastPreset = null; #tone = 0; #queued = false; #tops = new Set(); #next = 0; #others = 0; #eqAt = 0; #eqRead = 0

  subscribe(f) { this.#subs.add(f); return () => this.#subs.delete(f) }
  changed() { if (this.#queued) return; this.#queued = true; queueMicrotask(() => { this.#queued = false; this.#subs.forEach(f => f()) }) }

  async start() {
    const b = await hc.boot()
    Object.assign(this.prefs, b.prefs);
    setTop(this.prefs.top); this.mac = b.mac; this.version = b.version
    this.host = b.hostOverride || this.prefs.host
    this.prefs.device ||= crypto.randomUUID(); this.prefs.me ||= b.user.charAt(0).toUpperCase() + b.user.slice(1)
    this.presets = [...firstTime(b.presets, this.prefs.seen, originals), ...b.presets, ...library.map(p => ({ ...p, tuning: cleanPreset({ ...p, tuning: this.prefs.edits[p.id] }, p.id)?.tuning || p.tuning }))]; if (b.room) this.#useRoom(b.room)
    this.ready = true; hc.onPeer(m => this.#fromPeer(m)); this.#remember(); hc.savePrefs(this.prefs); if (this.presets.length > b.presets.length + library.length) this.#persist(); else this.#offer()
    hc.onLine(l => this.receive(l)); hc.onState(up => this.#linkChanged(up)); hc.onBusy(t => { this.busy = t; this.changed() }); hc.onUpdate(v => { this.update = v; this.changed() })
    hc.onMenu(m => m === 'undo' ? (document.activeElement?.tagName === 'INPUT' ? document.execCommand('undo') : this.undo()) : m === 'mute' ? this.set('MU', this.muted ? 'OFF' : 'ON') : this.setVolume(this.volume + (m === 'up' ? 0.5 : -0.5)))
    hc.start(this.host); setInterval(() => this.#poll(), 6000); setInterval(() => this.#watch(), 1000); this.changed()
  }
  pref(k, v) { this.prefs[k] = v; hc.savePrefs(this.prefs); if (k === 'share' || k === 'me') this.#offer(); this.changed() }
  reconnect() { this.connected = false; hc.start(this.host); this.changed() }
  changeHost(h) { h = h.trim(); if (!/^[A-Za-z0-9.-]+$/.test(h)) { this.say("That address doesn't look right."); return false } this.host = h; this.pref('host', h); this.reconnect(); return true }
  #linkChanged(up) {
    if (up === this.connected) return
    this.connected = up; this.#note(up ? 'Connected to the receiver' : 'Lost the receiver. Trying again…', up ? 'ok' : 'off')
    // Until the receiver says again which preset is on, nothing that belongs to a preset may be changed.
    if (up) { this.everConnected = true; this.refresh(); this.#poll() } else { delete this.raw.SPPR; this.testing = null }
    this.changed()
  }
  refresh() { startup.forEach(q => hc.send(q)) }

  // What the receiver tells us
  receive(line) {
    if (line.startsWith('CV')) return this.#layout(line)
    const p = parse(line); if (!p) return
    const [k, v] = p
    if (k.startsWith('SSFUN')) { this.inputNames[k.slice(5)] = v; return this.changed() }
    if (k === 'OPSMLALL') { if (v.startsWith('MOV01')) this.modeNames = new Set(); if (v.length > 6) this.modeNames.add(v.slice(6)); return this.changed() }
    // Ignore echoes of older values while the person is still dragging this control.
    if (this.#pending[k] && Date.now() - this.#pending[k] < 500 && this.raw[k] !== v) return
    if (this.raw[k] === v) return
    const old = this.raw[k]; this.raw[k] = v
    if (old !== undefined) this.#describe(k, v)
    if (old !== undefined && !(Date.now() - this.#pending[k] < 4000) && (k === 'MS' || snapshotKeys().includes(k))) this.#others = Date.now()
    if (k === 'SPPR') {
      if (this.#lastPreset && this.#lastPreset !== v) { this.#pending = {}; this.eq = {}; this.compareHold = null; this.undoStack = []; this.refresh(); this.#poll() }
      this.#lastPreset = v
    }
    if (k === 'SYSDA' || k === 'SI') { hc.send('OPSMLALL ?'); hc.send('OPINFASP ?') }
    if (k === 'PSGEQ' && v === 'ON' && this.selected) this.loadEQ(this.selected)
    this.changed()
  }
  /** The receiver lists the speakers it is set up with, then CVEND. That tells us which overhead pair this room has. */
  #layout(line) {
    if (line.trim() !== 'CVEND') { const m = /^CV(T[FMR])[LR] /.exec(line); if (m) this.#tops.add(m[1]); return }
    const t = ['TM', 'TR', 'TF'].find(x => this.#tops.has(x)); this.#tops.clear()
    if (!t || !setTop(t)) return
    delete this.eq.TRL; delete this.eq.TRR; this.roomKey++; this.pref('top', t)
  }
  #describe(k, v) {
    const t = { MV: () => ['Volume ' + this.volumeText, 'volume'], MU: () => [v === 'ON' ? 'Muted' : 'Sound back on', 'mute'], SI: () => ['Now listening to ' + this.inputName(v), 'input'],
      SYSDA: () => ['Sound type: ' + v, 'wave'], SYSMI: () => ['Sound mode: ' + v, 'speaker'], SPPR: () => ['Switched to Speaker Preset ' + v, 'layers'], 'PSMULTEQ:': () => ['Room correction: ' + curve(v), 'house'] }[k]
    if (t) this.#note(...t())
    else if (k.startsWith('SSLEV')) { const s = speakers.find(x => x.level === k); if (s) this.#note(`${s.name} ${this.dB(this.level(s))}`, 'sliders') }
  }
  #note(text, icon) {
    const f = this.log[0]
    if (f && f.icon === icon && Date.now() - f.time < 1500 && (icon === 'sliders' || icon === 'volume')) this.log.shift()
    this.log.unshift({ id: (this.log[0]?.id || 0) + 1, text, icon, time: Date.now() }); this.log.length = Math.min(60, this.log.length)
  }
  /** Keeps up with another person's app, the remote, or the receiver's own menus. Four short questions a second, and none while a control is being moved. */
  #watch() {
    if (!this.connected) return
    const now = Date.now(), last = Math.max(0, ...Object.values(this.#pending)); if (now - last < 1200) return
    for (let i = 0; i < 4; i++) hc.send(watched[this.#next++ % watched.length])
    if (now - this.#eqRead > 6000) this.#rereadEQ()
    if (this.#others && now - this.#others > 2500) { this.#others = 0; this.#follow() }
  }
  async #rereadEQ() {
    this.#eqRead = Date.now(); if (!this.eqOn || this.eqSwitching) return
    for (const id of Object.keys(this.eq)) { if (Date.now() - this.#eqAt < 1500) return; await this.loadEQ(by[id]) }
    this.#eqRead = Date.now()
  }
  /** When someone else picked another preset, the highlight moves to it here too. */
  #follow() {
    const { used, usedOn } = this.prefs, mine = this.presets.find(p => p.id === used)
    if (this.compareHold || !mine || usedOn !== this.preset || this.#fits(mine, true)) return
    const p = this.#bestFit(true); if (p) { this.#use(p.id); this.#lend(null); this.#note(`“${p.name}” was chosen on another device`, 'layers'); this.changed() }
  }
  async #poll() {
    if (!this.connected) return
    hc.send('OPINFASP ?'); hc.send('SYSDA ?'); hc.send('CV?')
    try {
      const x = await hc.get('info', 3), inTag = t => tag('Input', (new RegExp(`<${t}>[\\s\\S]*?</${t}>`).exec(x) || [''])[0]) || '–'
      this.video = { resolution: inTag('Resolution'), hdr: inTag('HDR'), depth: inTag('PixelDepth') }
    } catch {}
    try { this.backs = layout(await hc.get('speakers', 15), 5, 'Config') !== '5' } catch {}
    this.changed()
  }

  // Changing things
  get preset() { return this.raw.SPPR || '–' }
  get preset2Locked() { return this.preset === '2' && this.prefs.protect2 }
  /** Also locked for the instant before the receiver has said which preset is on. */
  get locked() { return this.preset2Locked || (this.preset !== '1' && this.preset !== '2') }
  get lockMessage() { return this.preset2Locked ? lockedText : 'Still finding out which preset is on. Try again in a moment.' }
  /** Changes one setting right away. The receiver is asked afterwards to confirm it really took it. */
  set(k, v, label) {
    if (!this.connected) { this.say(offText); return false }
    if (isPerPreset(k) && this.locked) { this.say(this.lockMessage); return false }
    if (this.raw[k] === v) return true
    if (label) this.checkpoint(label)
    this.#pending[k] = Date.now()
    const old = this.raw[k]; this.raw[k] = v
    if (old !== undefined) this.#describe(k, v)
    hc.send(command(k, v), k)
    const q = query(k); clearTimeout(this.#verify[q]); this.#verify[q] = setTimeout(() => hc.send(q), 900)
    this.changed(); return true
  }
  checkpoint(label) {
    const now = Date.now()
    if (label !== this.#last.label || now - this.#last.at > 2000) { this.undoStack.push({ label, tuning: this.snapshot(), seat: structuredClone(this.seat) }); if (this.undoStack.length > 60) this.undoStack.shift() }
    this.#last = { label, at: now }; this.compareHold = null
  }
  #fresh() { this.#last = { label: '', at: 0 } }
  undo() { const u = this.undoStack.pop(); if (!u) return; this.#fresh(); if (this.#push(u.tuning)) { if (u.seat) this.#keepSeat(u.seat); if (u.mode) this.#backTo(u.mode); if (u.mark) { this.#remark(u.mark); this.#lend(u.lent) } this.say('Undid: ' + u.label) } this.changed() }
  snapshot() {
    const t = { values: {} }
    for (const k of snapshotKeys()) if (this.raw[k] !== undefined) t.values[k] = this.raw[k]
    if (this.raw.PSGEQ === 'ON' && Object.keys(this.eq).length) t.eq = structuredClone(this.eq)
    return t
  }
  #push(t) {
    this.#eqWant.clear(); clearTimeout(this.#seatTimer)
    const v = fitTop(t.values)
    if (!this.connected) { this.say(offText); return false }
    if (this.locked && Object.keys(v).some(k => isPerPreset(k) && this.raw[k] !== v[k])) { this.say(this.lockMessage); return false }
    // The equaliser and room correction can't both be on, so switch the old one off first.
    const first = v.PSGEQ === 'ON' ? ['PSMULTEQ:', 'PSGEQ'] : ['PSGEQ', 'PSMULTEQ:'], last = []
    // Bass and treble only move while Tone control is on, and that needs Dynamic EQ to be off.
    if (v['PSTONE CTRL'] === 'ON') first.push('PSDYNEQ', 'PSTONE CTRL'); else last.push('PSTONE CTRL')
    for (const k of [...first, ...Object.keys(v).filter(k => !first.includes(k) && !last.includes(k)).sort(), ...last]) if (v[k] !== undefined) this.set(k, v[k])
    if (v.PSGEQ === 'ON' && t.eq) (async () => {
      const p = this.preset
      await sleep(600); await hc.set('audio', 10, '<GraphicEQ><SpeakerSelection>2</SpeakerSelection></GraphicEQ>').catch(() => {})
      for (const [s, c] of Object.entries(t.eq)) if (by[s] && this.preset === p && !this.locked) { this.eq[s] = c; await this.#writeEQ(by[s], c) }
      this.changed()
    })()
    return true
  }
  // Seats. The change for the seats is kept apart from the sound itself: `base` is the sound without it and `out` is what was sent.
  // That way presets are saved without it, a newly chosen preset gets it added, and turning it off brings back exactly what was there.
  get seat() { return { sel: [], spot: null, front: 0, height: 0, timing: true, base: {}, out: {}, ...this.prefs.seats[this.preset] } }
  #keepSeat(s) { this.prefs.seats = { ...this.prefs.seats, [this.preset]: s }; hc.savePrefs(this.prefs) }
  get seatsReady() { return this.connected && (this.preset === '1' || this.preset === '2') && this.raw.SSLEVFL !== undefined && this.raw.SSSDEFL !== undefined }
  get seatOn() { const s = this.seat; return s.sel.length > 0 || s.spot !== null || s.front !== 0 || s.height !== 0 }
  /** A setting as it would be without the seat change. If someone moved it since, their change counts as part of the sound. */
  #plain(k, s = this.seat) {
    const now = this.raw[k], sent = s.out[k], was = s.base[k]; if (now === undefined || sent === undefined || was === undefined) return now
    if (k.startsWith('SSSDE')) { const d = now - sent; return Math.abs(d) <= 3 ? was : String(clamp(+was + d, 0, 1800)).padStart(4, '0') } // the receiver rounds distances to about 3 cm
    return now === sent ? was : encode(clamp(number(was) + number(now) - number(sent), 38, 62))
  }
  #seatSpeakers() { return speakers.filter(s => !s.sub && this.present(s)) }
  /** `values` is a sound without any seat change; settings it doesn't have are taken from what is playing. */
  #planFor(s, values = {}) {
    const { gap, mic } = this.prefs.room4, seats = seatsAt(gap, mic), listeners = s.spot !== null ? [s.spot - micAt(gap, mic)] : s.sel.map(i => seats[i])
    return balance({ speakers: this.#seatSpeakers().map(x => ({ id: x.id, distance: (values[x.dist] ?? this.#plain(x.dist)) / 100 })), listeners, seats, top: topPair, front: s.front, height: s.height })
  }
  seatPlan() { return this.#planFor(this.seat) }
  /** Adds the seat change to a sound. Returns the settings to send and the new record of them. */
  #seated(s, values) {
    const plan = this.#planFor(s, values), base = {}, out = {}, on = s.sel.length || s.spot !== null || s.front || s.height
    if (on) for (const x of this.#seatSpeakers()) {
      const level = values[x.level] ?? this.#plain(x.level), dist = values[x.dist] ?? this.#plain(x.dist), m = plan.metres[x.id]
      if (level !== undefined) { base[x.level] = level; out[x.level] = encode(clamp(number(level) + plan.level[x.id], 38, 62)) }
      if (dist !== undefined) { base[x.dist] = dist; out[x.dist] = s.timing && Math.abs(m) >= 0.05 ? String(Math.round(clamp(+dist + m * 100, 30, 1800))).padStart(4, '0') : dist }
    }
    return { values: { ...values, ...out }, seat: { ...s, base, out } }
  }
  #plainValues() { const s = this.seat, v = {}; for (const k of Object.keys(s.out)) if (this.raw[k] !== undefined) v[k] = this.#plain(k, s); return v }
  setSeats(change, label) {
    if (!this.connected) return this.say(offText)
    if (this.locked) return this.say(this.lockMessage)
    if (!this.seatsReady) return
    const old = this.seat, r = this.#seated({ ...old, ...change }, this.#plainValues()), far = k => k.startsWith('SSSDE'), some = (o, f) => Object.fromEntries(Object.entries(o).filter(([k]) => f(k)))
    // Distances go out a moment later, so until then the record keeps the ones that were really sent.
    const record = n => ({ ...r.seat, [n]: { ...some(r.seat[n], k => !far(k)), ...some(old[n], far) } })[n]
    this.checkpoint(label); this.#keepSeat({ ...r.seat, base: record('base'), out: record('out') })
    for (const [k, v] of Object.entries(r.values)) if (k.startsWith('SSLEV')) this.set(k, v)
    // Loudness follows the slider. Distances wait until it rests, because the receiver may pause the sound for a moment to change them.
    const p = this.preset; clearTimeout(this.#seatTimer)
    this.#seatTimer = setTimeout(() => {
      if (!this.connected || this.preset !== p || this.locked) return
      const s = this.seat; for (const [k, v] of Object.entries(r.values)) if (far(k)) this.set(k, v)
      this.#keepSeat({ ...s, base: { ...some(s.base, k => !far(k)), ...some(r.seat.base, far) }, out: { ...some(s.out, k => !far(k)), ...some(r.seat.out, far) } })
    }, 450)
    this.changed()
  }
  setRow(change) { this.pref('room4', { ...this.prefs.room4, ...change }); if (this.seatOn) this.setSeats({}, 'Row of seats') }
  /** The sound as it is now, without the seat change. This is what presets store. */
  #ownSound() { const t = this.snapshot(); Object.assign(t.values, this.#plainValues()); if (plainModes.includes(this.#mode)) t.mode = this.#mode; return t }
  /** Plays a preset with the seat change added on top. */
  #pushSeated(t) {
    if (!this.seatOn || !this.seatsReady) return this.#push(t)
    const r = this.#seated(this.seat, { ...this.#plainValues(), ...fitTop(t.values) }); if (!this.#push({ ...t, values: r.values })) return false
    this.#keepSeat(r.seat); return true
  }
  say(t) { this.toast = t; clearTimeout(this.toastTimer); this.toastTimer = setTimeout(() => { this.toast = null; this.changed() }, 3200); this.changed() }

  // Speakers
  present(s) { return s.back ? this.backs : true }
  playing(s) { return this.connected && this.raw.PW === 'ON' && this.raw.OPINFASP?.[s.active] === '2' }
  level(s) { const n = number(this.raw[s.level]); return n === null ? 0 : n - 50 }
  setLevel(s, v, linked = true) {
    const n = clamp(Math.round(v * 2) / 2, -12, 12), d = n - this.level(s)
    if (!d || !this.set(s.level, encode(n + 50), s.name + ' loudness')) return
    const p = linked && this.prefs.linkPairs && by[s.partner]
    if (p) this.set(p.level, encode(clamp(this.level(p) + d, -12, 12) + 50))
  }
  distance(s) { return (+this.raw[s.dist] || 0) / 100 }
  setDistance(s, m) { this.set(s.dist, String(Math.round(clamp(m, 0.3, 18) * 100)).padStart(4, '0'), s.name + ' distance') }
  crossover(s) { return +this.raw[s.cross] || 80 }
  setCrossover(s, hz) { this.set(s.cross, String(hz).padStart(3, '0'), s.name + ' bass handover') }
  /** The receiver answers a preset switch with a full set of new values, so wait for it rather than guessing. */
  async selectPreset(n) {
    if (!this.connected) return this.say(offText)
    if (n === this.preset) return
    hc.send('SPPR ' + n); this.busy = `Switching to Preset ${n}…`; this.changed()
    // Sometimes the receiver ignores the first request, so ask once more before giving up.
    for (let i = 0; i < 40 && this.preset !== n; i++) { if (i === 20) hc.send('SPPR ' + n); await sleep(200) }
    await sleep(800); this.busy = null
    if (this.preset !== n) this.say(`The receiver stayed on Preset ${this.preset}. Please try again.`)
    this.changed()
  }
  // Listening style of a preset. Only Stereo and Auto are ever stored: every other style depends on the soundtrack that is playing.
  /** The style in the words the receiver takes as a command. It reports finer names, such as "DOLBY ATMOS", that it won't accept back. */
  get #mode() { const m = this.raw.MS || ''; return /NEURAL|DTS/.test(m) ? 'DTS SURROUND' : m.startsWith('DOLBY') ? 'DOLBY DIGITAL' : m.startsWith('AURO') ? 'AURO3D' : m }
  #backTo(m) { if (m && m !== this.#mode) this.chooseMode(m); if (!plainModes.includes(m)) this.#noteMode(undefined) }
  #noteMode(m) { this.prefs.modeBefore = { ...this.prefs.modeBefore, [this.raw.SI]: m }; hc.savePrefs(this.prefs) }
  /** A stereo preset switches to Stereo. The next ordinary preset on that input brings back the style from before, so films don't stay in stereo. */
  #useMode(mode) {
    const now = this.#mode, before = this.prefs.modeBefore[this.raw.SI]
    if (mode) { if (now && !plainModes.includes(now)) this.#noteMode(now); if (now !== mode) this.chooseMode(mode) } else if (before && plainModes.includes(now)) this.#backTo(before)
  }
  /** Plays a preset. Music presets change a few extras, such as tone, that a film preset may not mention.
   *  What those were before is kept in `lent`, and comes back with the next preset. So does anything else adjusted while the music preset played,
   *  and choosing the same preset again puts back everything adjusted since. */
  #play(id, t) {
    const lent = this.prefs.lent, back = {}, keep = {}, p = this.preset, v = fitTop(t.values)
    if (lent || (id === this.prefs.used && this.prefs.usedOn === p)) for (const k of this.#moved()) back[k] = this.prefs.usedAt[k]
    if (lent) for (const [k, was] of Object.entries(lent.v)) if (lent.p === p || !isPerPreset(k)) back[k] = Array.isArray(was) ? was[0] : was // version 2.7 kept pairs
    if (t.mode) { Object.assign(keep, back); for (const k of Object.keys(v)) { const was = back[k] ?? this.#plain(k); if (was !== undefined) keep[k] = was } }
    if (!this.#pushSeated({ ...t, values: { ...back, ...v } })) return false
    this.#useMode(t.mode); this.#lend(t.mode ? { p, v: keep } : null); return true
  }
  #lend(l) { this.prefs.lent = l; hc.savePrefs(this.prefs) }
  chooseMode(m) { if (this.connected) hc.send('MS' + m, 'MS') }
  chooseInput(i) { if (this.connected) hc.send('SI' + i, 'SI') }
  inputName(c) { return c === 'NET' ? 'HEOS Music' : c === 'BT' ? 'Bluetooth' : this.inputNames[c] || c || '–' }
  get volume() { return number(this.raw.MV) ?? 0 }
  get volumeMax() { return Math.min(this.prefs.cap, number(this.raw.MVMAX) ?? 80) }
  get volumeText() { return String(this.volume) }
  setVolume(v) { this.set('MV', encode(clamp(v, 0, this.volumeMax))) }
  get muted() { return this.raw.MU === 'ON' }
  dB(v) { return (v > 0 ? '+' : v < 0 ? '−' : '') + String(Math.round(Math.abs(v) * 10) / 10) + ' dB' }
  nudge(label, moves) {
    if (!this.connected) return this.say(offText)
    if (this.locked) return this.say(this.lockMessage)
    this.#fresh(); this.checkpoint(label)
    for (const [id, d] of moves) { const s = by[id]; if (this.present(s)) this.set(s.level, encode(clamp(this.level(s) + d, -12, 12) + 50)) }
    this.say(label)
  }

  // Tone of each speaker
  /** The receiver can go on reporting its equaliser as on, and refuse to switch it off, while room correction runs. It only counts without room correction. */
  get eqOn() { return this.raw.PSGEQ === 'ON' && this.raw['PSMULTEQ:'] === 'OFF' }
  async switchEQ(on) {
    if (!this.connected || this.locked) return this.set('PSGEQ', on ? 'ON' : 'OFF')
    this.#fresh(); this.checkpoint(on ? 'Equaliser on' : 'Equaliser off')
    if (!on) { this.set('PSGEQ', 'OFF'); this.set('PSMULTEQ:', 'FLAT'); return }
    this.eqSwitching = true
    try {
    this.set('PSMULTEQ:', 'OFF'); this.set('PSGEQ', 'ON'); await sleep(700)
    await hc.set('audio', 10, '<GraphicEQ><SpeakerSelection>2</SpeakerSelection></GraphicEQ>').catch(() => {})
    for (const s of speakers) if (this.present(s)) await this.loadEQ(s)
    } finally { this.eqSwitching = false; this.changed() }
  }
  async loadEQ(s) {
    if (!this.eqOn || s.eq === null) return
    const asked = Date.now()
    try { const x = await hc.get('audio', 10, `&opt1=${s.eq}&opt2=0`); if (tag('Channel', x) !== String(s.eq) || (this.eq[s.id] && this.#eqAt > asked - 800)) return // moved here meanwhile, so the answer is old
      this.eq[s.id] = eqBands.map(b => (+tag('Eq' + b, x) || 0) / 10); this.changed() } catch {}
  }
  setBand(s, band, v) {
    if (!this.connected) return this.say(offText)
    if (this.locked) return this.say(this.lockMessage)
    this.checkpoint(s.name + ' equaliser')
    const value = clamp(Math.round(v * 2) / 2, -20, 6), p = this.prefs.linkPairs && by[s.partner]
    for (const t of p ? [s, p] : [s]) {
      const c = [...(this.eq[t.id] || Array(9).fill(0))]; c[band] = value; this.eq[t.id] = c
      this.#writeSoon(t, c)
    }
    this.changed()
  }
  /** Sends tone changes while a slider is still moving: one speaker at a time, always its newest shape, so nothing piles up. */
  #writeSoon(s, c) { this.#eqAt = Date.now(); this.#eqWant.set(s.id, { s, c, p: this.preset }); this.#pumpEQ() }
  async #pumpEQ() {
    if (this.#eqBusy) return
    this.#eqBusy = true
    try { while (await sleep(60), this.#eqWant.size) { const [id, w] = this.#eqWant.entries().next().value; this.#eqWant.delete(id); if (!this.locked && this.eqOn && this.preset === w.p) await this.#writeEQ(w.s, w.c) } } finally { this.#eqBusy = false }
  }
  // Clarity screen: a few plain sliders that move groups of speakers and tone bands together
  async loadMissing(ids) { for (const i of ids) if (!this.eq[i] && this.present(by[i])) await this.loadEQ(by[i]) }
  /** Only speakers whose tone the receiver has told us, so nothing unknown is ever overwritten. */
  #known(ids) { return ids.filter(i => this.eq[i] && this.present(by[i])) }
  toneOf(ids, bands) { const i = this.#known(ids)[0]; return i ? bands.reduce((a, b) => a + this.eq[i][b], 0) / bands.length : null }
  #tones(ids, label, next) {
    if (!this.connected) return this.say(offText)
    if (this.locked) return this.say(this.lockMessage)
    const list = this.#known(ids); if (!this.eqOn || !list.length) return
    this.checkpoint(label)
    for (const i of list) { const c = next(this.eq[i]); this.eq[i] = c; this.#writeSoon(by[i], c) }
    this.changed()
  }
  shape(ids, bands, v, label) {
    v = clamp(Math.round(v * 2) / 2, -20, 6); const now = this.toneOf(ids, bands), d = v - now; if (now === null || !d) return
    this.#tones(ids, label, c => c.map((x, b) => bands.includes(b) ? clamp(Math.round((x + d) * 2) / 2, -20, 6) : x))
  }
  flatten(ids) { this.#fresh(); this.#tones(ids, 'Speakers back to 0', () => Array(9).fill(0)) }
  /** What a starting point would set here. Room correction is left out while the person's own tone is on: they can't both run. */
  #startValues(v) { return Object.entries(v).filter(([k]) => this.raw[k] !== undefined && !(k === 'PSMULTEQ:' && this.eqOn)) }
  matches(v) { const e = this.#startValues(v); return this.connected && e.length > 0 && e.every(([k, x]) => this.raw[k] === x) }
  applyStart(label, v) {
    if (!this.connected) return this.say(offText)
    if (this.locked) return this.say(this.lockMessage)
    this.#fresh(); this.checkpoint(label); this.#fresh()
    for (const [k, x] of this.#startValues(v)) this.set(k, x)
    this.say(label)
  }
  async #writeEQ(s, c) {
    if (s.eq === null) return
    try { await hc.set('audio', 10, `<GraphicEQ><AdjustEQ><Channel>${s.eq}</Channel>${eqBands.map((b, i) => `<Eq${b}>${Math.round(c[i] * 10)}</Eq${b}>`).join('')}</AdjustEQ></GraphicEQ>`) }
    catch (e) { this.say('Equaliser: ' + reason(e)) }
  }

  // Test sound
  async testSound(s) {
    const mine = ++this.#tone, was = this.testing
    if (was === s) return this.stopTone()
    if (!this.connected) return this.say(offText)
    try { this.testing = s; this.changed(); await hc.set('speakers', 20, `<Speaker index="${s.tone}">${Math.round(this.level(s) * 10)}</Speaker>`); await sleep(5000); if (mine === this.#tone) await this.stopTone() }
    catch (e) { if (mine === this.#tone) { this.testing = null; this.say('Test sound: ' + reason(e)) } }
  }
  async stopTone() { this.testing = null; this.changed(); await hc.set('speakers', 20, '<StopTestTone></StopTestTone>').catch(() => {}) }

  // Back speakers. Changing the layout can silence the fronts, so the wiring is checked and repaired.
  async setBacks(on) {
    if (!this.connected || this.locked) return this.say(this.connected ? this.lockMessage : offText)
    this.busy = on ? 'Turning on the back speakers…' : 'Turning off the back speakers…'; this.changed()
    const put = x => hc.set('speakers', 15, x), look = () => hc.get('speakers', 15)
    try {
      await put(`<Config index="5">${on ? 7 : 5}</Config>`); await sleep(4000)
      let x = await look()
      if (layout(x, 2, 'Conn') === '2') {
        if (on) for (const c of [1, 2]) { await put(`<Conn index="5">${c}</Conn>`); await sleep(3000) }
        await put('<Conn index="2">1</Conn>'); await sleep(3000); x = await look()
      }
      this.backs = layout(x, 5, 'Config') !== '5'; this.refresh()
      this.say(layout(x, 2, 'Conn') === '2' ? 'Check your front speakers: the receiver moved them to the pre-out.' : this.backs !== on ? "The receiver didn't accept that change." : on ? 'Back speakers on. Room correction is now off.' : 'Back speakers off. Room correction is available again.')
    } catch (e) { this.say(reason(e)) }
    this.busy = null; this.changed()
  }

  // Presets
  /** Whether one setting is as these values say, ignoring the seat change, small distance rounding, and an equaliser flag that has no effect. */
  #same(k, v) {
    const now = this.#plain(k); if (now === v[k]) return true
    return k === 'PSGEQ' ? this.raw['PSMULTEQ:'] !== 'OFF' && v['PSMULTEQ:'] !== 'OFF' : k.startsWith('SSSDE') && Math.abs(now - v[k]) <= 3
  }
  /** Settings that were moved since the current preset was chosen, whether or not the preset mentions them. */
  #moved() { const at = this.prefs.usedAt; return at ? Object.keys(at).filter(k => this.raw[k] !== undefined && !this.#same(k, at)) : [] }
  /** Whether the receiver is set exactly as this preset says. With `heard`, settings the receiver never reports are left out. */
  #fits(p, heard) {
    const v = fitTop(p.tuning.values), e = Object.keys(v).filter(k => !heard || this.raw[k] !== undefined)
    return e.length > 0 && e.every(k => this.#same(k, v))
      && (!p.tuning.mode || p.tuning.mode === this.#mode || (p.tuning.mode === 'AUTO' && this.#mode === 'STEREO'))
  }
  /** The preset to highlight: the one chosen last on this speaker preset, even if something was adjusted since. Without a choice, the one that fits. */
  get activePreset() {
    if (!this.connected) return
    const { used, usedOn } = this.prefs; if (used && (!usedOn || usedOn === this.preset) && this.presets.some(p => p.id === used)) return used
    return this.#bestFit()?.id
  }
  /** Several can fit at once, because the 2.1 preset sets very little. The one that says the most wins. */
  #bestFit(heard) {
    const on = this.presets.filter(p => this.#fits(p, heard))
    const size = p => Object.keys(p.tuning.values).length
    return on.reduce((a, b) => a && size(a) >= size(b) ? a : b, undefined)
  }
  /** True when the highlighted preset no longer sounds exactly as saved. */
  adjusted(p) {
    const eq = this.eqOn && p.tuning.eq
    return !this.#fits(p) || (p.id === this.prefs.used && this.#moved().length > 0) || (!!eq && Object.entries(this.eq).some(([s, c]) => c.some((n, i) => Math.abs(n - (eq[s]?.[i] ?? 0)) > 0.05)))
  }
  /** A preset the person has saved changes into can go back to how it first was. */
  changedByYou(p) { return !!(p.builtIn ? this.prefs.edits[p.id] : this.prefs.defaults[p.id]) }
  /** Remembers how the preset first was. `extra` holds what settings the preset didn't mention were set to before they were added to it. */
  #keepDefault(p, extra = {}) { const d = this.prefs.defaults[p.id]; this.prefs.defaults = { ...this.prefs.defaults, [p.id]: { tuning: d?.tuning || structuredClone(p.tuning), on: this.preset, extra: { ...extra, ...d?.extra } } } }
  #forget(id) { for (const k of ['defaults', 'edits']) { const { [id]: _, ...rest } = this.prefs[k]; this.prefs[k] = rest } }
  /** Saves what was adjusted into the preset. Only what it already held, or what was moved while it played, goes in, so a music preset stays free of speaker levels. */
  saveChanges(p) {
    if (!this.connected) return this.say(offText)
    const own = this.#ownSound(), v = fitTop(p.tuning.values), at = this.prefs.used === p.id && this.prefs.usedAt || {}, moved = this.prefs.used === p.id ? this.#moved() : [], values = { ...v }, extra = {}
    for (const k of new Set([...Object.keys(v), ...moved])) if (own.values[k] !== undefined && !(k in v && this.#same(k, v))) { values[k] = own.values[k]; if (!(k in v)) extra[k] = at[k] }
    const m = p.tuning.mode, now = this.#mode, mode = m && (m === now || (m === 'AUTO' && now === 'STEREO') ? m : plainModes.includes(now) ? now : undefined)
    this.#keepDefault(p, extra); const first = this.prefs.defaults[p.id]
    p.tuning = { values, ...(this.eqOn && own.eq ? { eq: own.eq } : {}), ...(mode ? { mode } : {}) }
    if (p.builtIn) this.prefs.edits = { ...this.prefs.edits, [p.id]: p.tuning }
    else { p.created = this.#now(); if (p.from) { this.#forget(p.id); delete p.from; p.id = crypto.randomUUID().toUpperCase(); this.prefs.defaults[p.id] = first } }
    if (this.prefs.lent) this.prefs.lent = { ...this.prefs.lent, v: { ...extra, ...this.prefs.lent.v } }
    this.#use(p.id); this.#persist(); this.say(`Saved your changes in “${p.name}”`)
  }
  /** Back to how the preset first was. If it is the one playing, that is heard right away. */
  resetPreset(p) {
    const d = this.prefs.defaults[p.id], from = p.builtIn ? library.find(x => x.id === p.id)?.tuning : d?.tuning; if (!from) return
    const on = this.connected && this.activePreset === p.id && !this.locked, extra = Object.fromEntries(Object.entries(d?.extra || {}).filter(([k]) => d.on === this.preset || !isPerPreset(k)).map(([k, v]) => [k, this.prefs.lent?.v[k] ?? v]))
    p.tuning = structuredClone(from); if (!p.builtIn) p.created = this.#now()
    this.#forget(p.id); this.#persist()
    if (on) this.apply(p, { ...p.tuning, values: { ...extra, ...p.tuning.values } })
    this.say(`“${p.name}” is back to default`)
  }
  #persist() { this.#remember(); hc.savePrefs(this.prefs); hc.savePresets(this.presets.filter(p => !p.builtIn)).catch(e => this.say("Couldn't save your presets: " + reason(e))); this.#offer(); this.changed() }

  // Sharing with the other computer at home
  /** Every version this computer has ever had, so deleted presets and older versions never come back. */
  #remember() { this.prefs.seen = [...new Set([...this.prefs.seen, ...this.presets.filter(p => !p.builtIn).map(key)])].slice(-2000) }
  #offer() { hc.offer(this.prefs.share ? { device: this.prefs.device, name: this.prefs.me, presets: offer(this.presets), room: this.roomData } : null) }
  #useRoom(r) { this.roomData = r; setRoom(r.room); this.roomKey++ }
  #fromPeer(m) {
    if (!this.prefs.share || !m || !Array.isArray(m.presets) || m.device === this.prefs.device) return
    const who = String(m.name || 'the other computer').slice(0, 24); this.peer = { name: who, at: Date.now() }
    if (!this.roomData) { const r = cleanRoom(m.room); if (r) { this.#useRoom(r); hc.saveRoom(r) } }
    const theirs = m.presets.slice(0, 200).map(p => typeof p?.id === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(p.id) ? cleanPreset(p, p.id) : null).filter(Boolean)
    const mine = this.presets.filter(p => !p.builtIn), r = merge(mine, this.prefs.seen, theirs, who, () => crypto.randomUUID().toUpperCase())
    if (r.added.length) {
      this.presets = [...r.presets, ...this.presets.filter(p => p.builtIn)]; this.prefs.seen = r.seen; this.#persist()
      this.#note(`From ${who}: ${r.added.map(p => p.name).join(', ')}`, 'layers'); this.say(r.added.length === 1 ? `Got “${r.added[0].name}” from ${who}` : `Got ${r.added.length} presets from ${who}`)
    } else if (r.seen.length !== this.prefs.seen.length) { this.prefs.seen = r.seen; hc.savePrefs(this.prefs) }
    this.changed()
  }
  #now() { return Date.now() / 1000 - 978307200 }
  /** The preset that already has this name, however it is capitalised. */
  named(name) { const n = name.trim().toLowerCase(); return n ? this.presets.find(p => p.name.trim().toLowerCase() === n) : undefined }
  savePreset(name, icon) {
    if (!this.connected || !this.raw.SSLEVFL) return this.say('Connect to the receiver first.')
    const old = this.named(name.trim() || 'My sound')
    if (old?.builtIn) return this.say('That name belongs to a preset that comes with the app. Please choose another.')
    if (old) { old.icon = icon; return this.overwrite(old) }
    const p = { id: crypto.randomUUID().toUpperCase(), name: name.trim() || 'My sound', icon, note: 'Saved by you', created: this.#now(), builtIn: false, tuning: this.#ownSound() }
    this.presets.unshift(p); this.#use(p.id); this.#persist(); this.say(`Saved “${p.name}”`)
  }
  overwrite(p) { if (!this.connected || p.builtIn) return this.say(offText); this.#keepDefault(p); const first = this.prefs.defaults[p.id]; p.tuning = this.#ownSound(); p.created = this.#now(); if (p.from) { this.#forget(p.id); delete p.from; p.id = crypto.randomUUID().toUpperCase(); this.prefs.defaults[p.id] = first } this.#use(p.id); this.#persist(); this.say(`Updated “${p.name}”`) }
  rename(p, n) { if (n.trim() && !p.builtIn) { p.name = n.trim(); this.#persist() } }
  remove(p) { if (!p.builtIn) { this.presets = this.presets.filter(x => x !== p); this.#forget(p.id); this.#persist() } }
  async importPreset() {
    const r = await hc.importPreset(); if (!r) return
    const p = cleanPreset(r.data, crypto.randomUUID().toUpperCase())
    if (!p) return this.say("That file isn't a Home Cinema preset.")
    p.created = this.#now(); this.presets.unshift(p)
    this.#persist(); this.say(`Added “${p.name}”`)
  }
  // Audyssey files
  /** Reads the file and shows what is in it. Nothing is saved or sent until the person chooses. */
  async openAudyssey() {
    const r = await hc.importAudyssey(); if (!r) return
    const from = r.data?.speakers; if (!from) return this.say("That file isn't an Audyssey file this app can read.")
    // The overhead pair: the one the receiver uses if the file has it, otherwise whichever pair the file has.
    const pair = [topPair, 'TM', 'TR', 'TF'].find(t => from[t + 'L'] || from[t + 'R']), rows = []
    for (const s of speakers) {
      const code = s.id.startsWith('TR') ? pair && pair + s.id.slice(2) : s.id, e = code && from[code]; if (!e) continue
      const row = { s, code, hz: e.hz, db: e.db }
      if (e.level !== undefined) { row.level = clamp(Math.round(e.level * 2) / 2, -12, 12); row.cut = Math.abs(e.level) > 12.25 }
      if (e.distance !== undefined && e.distance <= 18.3) row.distance = clamp(Math.round(e.distance * 100) / 100, 0.3, 18)
      if (s.cross && e.crossover) row.crossover = e.crossover
      rows.push(row)
    }
    if (!rows.length) return this.say('No speakers this app knows were found in that file.')
    const settings = rows.some(x => x.level !== undefined || x.distance !== undefined || x.crossover), curves = rows.some(x => x.hz)
    if (!settings && !curves) return this.say('That file has no speaker settings or measurements in it.')
    this.audyssey = { name: r.file.slice(0, 60), rows, settings, curves, moved: pair && pair !== topPair ? { TF: 'Top Front', TM: 'Top Middle', TR: 'Top Rear' }[pair] : null, topName: topName(), otherModel: r.data.model && !/cinema\s*50/i.test(r.data.model) ? r.data.model : null }
    this.changed()
  }
  closeAudyssey() { this.audyssey = null; this.changed() }
  /** Keeps it as a preset and shows its measurements in the 3D room. With `now`, also plays it, which Undo can take back. */
  keepAudyssey(now) {
    const a = this.audyssey; if (!a) return
    if (now && !this.connected) return this.say(offText)
    if (now && this.locked) return this.say(this.lockMessage)
    this.audyssey = null
    if (a.curves) {
      const list = {}
      for (const x of a.rows) if (x.hz) list[x.s.id] = { distance: x.distance ?? (this.distance(x.s) || 2.5), level: x.level ?? this.level(x.s), crossover: x.crossover, hz: x.hz, db: x.db }
      const r = { room: { speakers: list } }; this.#useRoom(r); hc.saveRoom(r)
    }
    if (!a.settings) { this.#offer(); this.say('Room measurements added. Open a speaker in Theatre to see them.'); return this.changed() }
    const values = {}
    for (const x of a.rows) {
      if (x.level !== undefined) values[x.s.level] = encode(x.level + 50)
      if (x.distance !== undefined) values[x.s.dist] = String(Math.round(x.distance * 100)).padStart(4, '0')
      if (x.crossover) values[x.s.cross] ??= String(x.crossover).padStart(3, '0')
    }
    const p = { id: crypto.randomUUID().toUpperCase(), name: a.name, icon: 'waveform.badge.magnifyingglass', note: 'From an Audyssey file.', created: this.#now(), builtIn: false, tuning: { values } }
    const old = this.named(p.name), q = old && !old.builtIn ? old : p
    if (q === old) { this.#forget(old.id); old.tuning = p.tuning; old.created = p.created; if (old.from) { delete old.from; old.id = p.id } } else this.presets.unshift(p)
    this.#persist()
    if (now) this.apply(q); else this.say(q === old ? `Updated “${q.name}”` : `Saved “${q.name}”`)
  }
  async exportPreset(p) { try { if (await hc.exportPreset(p)) this.say('Saved to a file') } catch (e) { this.say(reason(e)) } }
  async backup() { if (!this.connected) return this.say(offText); try { if (await hc.backup()) this.say('Backup saved') } catch (e) { this.say(reason(e)) } }
  /** Which preset is chosen, on which speaker preset, and how everything was set at that moment. */
  #use(id) { this.#remark({ used: id, usedOn: this.preset, usedAt: this.#ownSound().values }) }
  get #mark() { const { used, usedOn, usedAt } = this.prefs; return { used, usedOn, usedAt } }
  #remark(m) { Object.assign(this.prefs, m); hc.savePrefs(this.prefs) }
  apply(p, tuning = p.tuning) {
    this.#fresh(); const { lent } = this.prefs, mark = this.#mark, before = this.snapshot(), seat = structuredClone(this.seat), mode = this.#mode
    if (this.#play(p.id, tuning)) { this.undoStack.push({ label: `“${p.name}”`, tuning: before, seat, mode, mark, lent }); this.#use(p.id); this.compareHold = null; this.say(`Playing “${p.name}”`) }
  }
  /** Flip between what you had and another preset, to hear the difference. */
  compare(p) {
    if (this.compareHold) { const h = this.compareHold; if (this.#push(h.tuning)) { this.#keepSeat(h.seat); this.#backTo(h.mode); this.#remark(h.mark); this.#lend(h.lent); this.compareHold = null; this.say('Back to your sound') } }
    else { const mine = { tuning: this.snapshot(), seat: structuredClone(this.seat), mode: this.#mode, mark: this.#mark, lent: this.prefs.lent }; if (this.#play(p.id, p.tuning)) { this.#use(p.id); this.compareHold = mine; this.say(`Now hearing “${p.name}”. Press again to go back.`) } }
  }
}
export const store = new Store()
