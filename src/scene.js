import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { speakers, by, positions, seat } from './models.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const rgb = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace)
const amber = rgb(1, 0.70, 0.33), teal = rgb(0.30, 0.83, 0.86), white = rgb(1, 1, 1)
const { sin, cos, min, max, exp, abs, PI, sqrt } = Math
const clamp = (v, a, b) => min(b, max(a, v))
const SEAT = V(...seat), UP = V(0, 1, 0), BAR = 0.72

/** Builds the room and animates it. */
export class Room {
  constructor(canvas, hooks) {
    this.canvas = canvas; this.hooks = hooks
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    this.gl.toneMapping = THREE.ACESFilmicToneMapping; this.gl.toneMappingExposure = 1.5
    this.scene = new THREE.Scene(); this.scene.background = rgb(0.012, 0.012, 0.012); this.scene.fog = new THREE.Fog(this.scene.background, 12, 24)
    this.cam = new THREE.PerspectiveCamera(42, 1, 0.05, 60)
    this.eye = V(0, 9, 13); this.look = V(0, 1, -0.5); this.fromEye = this.eye.clone(); this.fromLook = this.look.clone(); this.up = UP.clone()
    Object.assign(this, { flight: 0, turn: 0, tilt: 0, zoom: 1, fov: 42, bank: 0, dim: 0, seatYaw: 0, seatPitch: 0, yaw: 0, pitch: 0, mode: 'overview', calm: false, shock: 1, shockAt: V(), shown: 0, bass: 0, mids: 0, mx: 0, my: 0, selected: null, hovered: null, testing: null, open: false, active: true, last: 0, t: 0 })
    this.rigs = {}; this.roomLights = []; this.targets = []
    this.buildRoom(); speakers.forEach(s => this.buildSpeaker(s)); this.buildExtras()
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })
    this.fx = new EffectComposer(this.gl, rt); this.fx.addPass(new RenderPass(this.scene, this.cam))
    this.fx.addPass(this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.55, 0.82)); this.fx.addPass(new OutputPass())
    this.quality = min(devicePixelRatio, 2); this.slow = 0; this.quick = 0
    this.ray = new THREE.Raycaster(); this.watch(); this.resize()
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(canvas.parentElement)
    this.gl.setAnimationLoop(t => this.frame(t / 1000))
  }
  dispose() { this.gl.setAnimationLoop(null); this.ro.disconnect(); this.off.abort(); this.fx.dispose(); this.scene.traverse(o => { o.geometry?.dispose(); [].concat(o.material || []).forEach(m => { m.map?.dispose(); m.dispose() }) }); this.gl.dispose() }
  resize() {
    // Never smaller than 64: the glow is drawn at up to 1/64 size, and a zero-sized picture is an error.
    const p = this.canvas.parentElement, w = max(64, p?.clientWidth || 0), h = max(64, p?.clientHeight || 0)
    this.w = w; this.h = h; this.gl.setPixelRatio(this.quality); this.gl.setSize(w, h, false); this.fx.setPixelRatio(this.quality); this.fx.setSize(w, h)
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix()
  }

  // Building blocks
  mat(c, rough = 0.7, metal = 0, glow = null) { return new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal, emissive: glow || 0, emissiveIntensity: 1 }) }
  light(c, opacity = 1) { return new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }) }
  add(g, m, p, parent = this.scene) { const n = new THREE.Mesh(g, m); n.position.set(...p); parent.add(n); return n }
  box(w, h, d, r = 0) { return r ? new RoundedBoxGeometry(w, h, d, 4, min(r, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d) }

  buildRoom() {
    const { scene } = this
    this.add(new THREE.PlaneGeometry(40, 40), this.mat(rgb(0.10, 0.085, 0.085), 0.42, 0.1), [0, 0, 0]).rotation.x = -PI / 2
    const wall = this.mat(rgb(0.20, 0.165, 0.165), 0.95), panel = this.mat(rgb(0.27, 0.20, 0.195), 1)
    this.add(this.box(6.4, 3, 0.08), wall, [0, 1.5, -3.35])
    const strip = this.mat(0, 0.7, 0, amber); strip.emissiveIntensity = 1.6
    for (const x of [-3.2, 3.2]) {
      this.add(this.box(0.08, 3, 5.2), wall, [x, 1.5, -0.75])
      for (let i = 0; i < 4; i++) this.add(this.box(0.05, 2.1, 0.95, 0.02), panel, [x - Math.sign(x) * 0.06, 1.3, -2.6 + i * 1.22])
      this.add(this.box(0.025, 0.025, 5), strip, [x * 0.982, 2.86, -0.75])
    }
    // Screen, with slowly drifting light on it
    this.picture = new THREE.CanvasTexture(picture()); this.picture.colorSpace = THREE.SRGBColorSpace; this.picture.wrapS = THREE.MirroredRepeatWrapping
    this.screen = new THREE.MeshBasicMaterial({ map: this.picture, toneMapped: true })
    this.add(this.box(3, 1.34, 0.04, 0.01), this.mat(0, 0.4), [0, 1.66, -3.28]); this.add(new THREE.PlaneGeometry(2.88, 1.22), this.screen, [0, 1.66, -3.25])
    RectAreaLightUniformsLib.init()
    this.screenLight = new THREE.RectAreaLight(rgb(0.62, 0.78, 1), 2, 2.8, 1.2); this.screenLight.position.set(0, 1.66, -3.1); this.screenLight.lookAt(0, 1.66, 5); scene.add(this.screenLight)
    const omni = (c, i, p, far = 7, decay = 1.3) => { const l = new THREE.PointLight(c, i, far, decay); l.position.set(...p); scene.add(l); this.roomLights.push([l, i]) }
    for (const z of [-2, 0.2]) for (const x of [-1.9, 1.9]) omni(amber, 3.4, [x, 2.5, z])
    omni(white, 6, [0, 3.6, 3.6], 11)
    scene.add(new THREE.HemisphereLight(rgb(0.80, 0.85, 1), rgb(0.35, 0.25, 0.2), 0.55))
    // Rug, sofa, low cabinet
    this.sofa = new THREE.Group(); this.sofa.position.z = seat[2] - 1; scene.add(this.sofa)
    this.add(this.box(3.6, 0.015, 2.3), this.mat(rgb(0.24, 0.16, 0.16), 1), [0, 0.008, 0.45], this.sofa)
    const leather = this.mat(rgb(0.42, 0.25, 0.19), 0.48)
    this.add(this.box(2.3, 0.24, 0.82, 0.08), leather, [0, 0.30, 1.05], this.sofa)
    for (let i = 0; i < 3; i++) { this.add(this.box(0.70, 0.15, 0.70, 0.06), leather, [-0.72 + i * 0.72, 0.46, 1], this.sofa); this.add(this.box(0.70, 0.52, 0.20, 0.08), leather, [-0.72 + i * 0.72, 0.68, 1.4], this.sofa).rotation.x = 0.16 }
    for (const x of [-1.24, 1.24]) this.add(this.box(0.22, 0.5, 0.9, 0.08), leather, [x, 0.36, 1.05], this.sofa)
    this.add(this.box(1.25, 0.28, 0.42, 0.02), this.mat(rgb(0.17, 0.12, 0.10), 0.35), [0, 0.14, -2.9])
  }

  buildSpeaker(s) {
    const id = s.id, p = V(...positions[id]), tint = s.sub ? teal : amber
    const r = this.rigs[id] = { s, root: new THREE.Group(), body: new THREE.Group(), cones: [], rings: [], beam: [], drivers: [], mats: [], gain: 0, target: 0, level: 0, lift: 0, liftV: 0, pop: 0, open: 0, openGoal: 0, beamShow: 0, fade: 1, fadeGoal: 1 }
    const mine = m => { r.mats.push(m); return m }
    r.root.position.copy(p)
    const shape = { FL: [[0.30, 1.25, 0.36], [[0.42, 0.055, 0], [0.22, 0.105, 0], [-0.05, 0.105, 0], [-0.32, 0.105, 0]]], C: [[0.86, 0.25, 0.30], [[0, 0.09, -0.28], [0, 0.045, 0], [0, 0.09, 0.28]]], SW: [[0.5, 0.52, 0.5], [[0, 0.195, 0]]], SL: [[0.24, 0.4, 0.24], [[0.1, 0.04, 0], [-0.06, 0.085, 0]]], top: [[0.26, 0.26, 0.2], [[0, 0.085, 0]]] }
    const [size, drivers] = shape[{ FL: 'FL', FR: 'FL', C: 'C', SW: 'SW', SL: 'SL', SR: 'SL', SBL: 'SL', SBR: 'SL' }[id] || 'top'], [w, h, d] = size
    const floor = ['FL', 'FR', 'SW', 'C'].includes(id)
    r.body.position.y = floor ? h / 2 : 0; r.half = w / 2
    r.cabinet = this.add(this.box(w, h, d, 0.025), mine(this.mat(rgb(0.36, 0.22, 0.15), 0.32)), [0, 0, 0], r.body)
    r.baffle = this.add(this.box(w * 0.92, h * 0.95, 0.015, 0.006), mine(this.mat(rgb(0.10, 0.10, 0.10), 0.5)), [0, 0, d / 2 + 0.004], r.body)
    const glow = r.glow = mine(this.mat(rgb(0.05, 0.05, 0.05), 0.3, 0.4, amber)), steel = mine(this.mat(rgb(0.5, 0.5, 0.5), 0.3, 0.8)), magnet = mine(this.mat(rgb(0.25, 0.25, 0.25), 0.35, 0.7)), paper = mine(this.mat(rgb(0.24, 0.24, 0.24), 0.45, 0.3))
    const cyl = (a, b, hh, seg = 40) => new THREE.CylinderGeometry(a, b, hh, seg)
    for (const [y, R, x] of drivers) {
      const g = new THREE.Group(), back = new THREE.Group(); g.position.set(x, y, d / 2 + 0.016); r.body.add(g); g.add(back)
      this.add(new THREE.TorusGeometry(R, R * 0.07, 12, 48), glow, [0, 0, 0], g)
      const cone = this.add(cyl(R * 0.28, R * 0.92, 0.02), paper, [0, 0, -0.004], g); cone.rotation.x = PI / 2; r.cones.push(cone)
      // The parts you only see when the speaker opens
      this.add(cyl(R * 0.95, R * 0.42, R * 0.75), steel, [0, 0, -R * 0.42], back).rotation.x = PI / 2
      this.add(cyl(R * 0.52, R * 0.52, R * 0.34), magnet, [0, 0, -R * 0.95], back).rotation.x = PI / 2
      this.add(new THREE.TorusGeometry(R * 0.52, R * 0.03, 8, 40), glow, [0, 0, -R * 0.8], back)
      back.visible = false; r.drivers.push({ g, back, home: g.position.clone() })
    }
    const board = r.board = new THREE.Group(); board.position.set(0, -h * 0.3, -d * 0.22); board.visible = false; r.body.add(board)
    this.add(this.box(w * 0.6, 0.012, d * 0.4), mine(this.mat(rgb(0.09, 0.45, 0.30), 0.5)), [0, 0, 0], board)
    for (let i = 0; i < 3; i++) this.add(cyl(0.016, 0.016, 0.035, 16), i === 1 ? glow : steel, [(i - 1) * w * 0.18, 0.022, 0], board)
    if (s.sub) r.labels = [['Big cone: deep rumble you can feel', r.drivers[0].g], ['Built-in amp: gives it the power', board]]
    else if (drivers.length === 1) r.labels = [['Cone: moves the air to make sound', r.drivers[0].g], ['Splitter: shares out the sound', board]]
    else {
      const i = drivers.map(x => x[1]), small = i.indexOf(min(...i)), big = i.indexOf(max(...i))
      r.labels = [['Tweeter: sparkle and detail', r.drivers[small].g], ['Woofer: voices and punch', r.drivers[big].g], ['Splitter: shares out the sound', board]]
    }
    const dot = new THREE.SphereGeometry(0.018, 20, 14)
    for (let i = 0; i < 12; i++) { const n = this.add(dot, this.light(tint), [0, 0, 0]); n.visible = false; r.beam.push(n) }
    // Sound waves
    const main = drivers.reduce((a, b) => b[1] > a[1] ? b : a)
    for (let i = 0; i < 3; i++) r.rings.push(this.add(new THREE.TorusGeometry(0.24, 0.005, 8, 64), this.light(tint, 0), [id === 'C' ? 0 : main[2], id === 'FL' || id === 'FR' ? 0.05 : main[0], d / 2], r.body))
    r.halo = this.add(new THREE.TorusGeometry(max(w, d) * 0.85, 0.005, 8, 72), this.light(white, 0), [0, floor ? 0.02 : -h / 2 - 0.03, 0], r.root); r.halo.rotation.x = PI / 2
    const metal = mine(this.mat(rgb(0.25, 0.25, 0.25), 0.4, 0.7))
    if (['SL', 'SR', 'SBL', 'SBR'].includes(id)) { this.add(cyl(0.018, 0.018, p.y - 0.2, 14), metal, [0, -(p.y + 0.2) / 2, 0], r.root); this.add(cyl(0.15, 0.15, 0.02), metal, [0, -p.y + 0.01, 0], r.root) }
    if (id === 'TRL' || id === 'TRR') this.add(cyl(0.02, 0.02, 0.28, 14), metal, [0, 0.2, 0], r.root)
    // Easier to click than the cabinet alone
    const hit = this.add(this.box(w + 0.2, h + 0.2, d + 0.2), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), [0, 0, 0], r.body); hit.userData.id = id; hit.visible = false; this.targets.push(hit)
    r.root.add(r.body); this.scene.add(r.root); r.root.updateMatrixWorld(true)
    // Face the sofa
    const at = r.at = p.clone().add(r.body.position), aim = SEAT.clone()
    if (floor) aim.y = at.y
    if (s.sub || id === 'C') aim.x = at.x * 0.6
    if (id === 'TRL' || id === 'TRR') aim.x = at.x
    r.body.lookAt(aim)
    r.tag = p.clone().add(r.body.position); r.tag.y += id === 'FL' || id === 'FR' ? 0.80 : s.sub ? 0.42 : id === 'C' ? 0.27 : 0.34
  }

  buildExtras() {
    this.burst = this.add(new THREE.TorusGeometry(0.5, 0.01, 8, 90), this.light(amber, 0), [0, 0, 0]); this.burst.rotation.x = PI / 2
    // Loudness light bar
    this.bar = new THREE.Group(); this.bar.visible = false; this.scene.add(this.bar); this.barMats = []
    const lit = (c, o = 1) => { const m = this.light(c, o); m.userData.o = o; this.barMats.push(m); return m }
    this.add(new THREE.CapsuleGeometry(0.008, BAR, 6, 12), lit(white, 0.3), [0, 0, 0], this.bar)
    this.marks = [-2, -1, 0, 1, 2].map(i => this.add(this.box(i ? 0.045 : 0.075, 0.004, 0.004), lit(white, i ? 0.4 : 0.8), [0, i * BAR / 4, 0], this.bar))
    this.fill = this.add(new THREE.CylinderGeometry(0.013, 0.013, 1, 16), lit(amber), [0, 0, 0], this.bar)
    this.bead = this.add(new THREE.SphereGeometry(0.036, 24, 16), lit(rgb(1, 0.86, 0.62)), [0, 0, 0], this.bar)
    this.grab = this.add(this.box(0.16, BAR + 0.16, 0.16), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), [0, 0, 0], this.bar); this.grab.visible = false
    this.key = new THREE.SpotLight(rgb(1, 0.90, 0.78), 0, 6, 0.75, 1, 1.2); this.scene.add(this.key, this.key.target)
  }

  // Mouse and touchpad
  watch() {
    const c = this.canvas, h = this.hooks; this.off = new AbortController(); const o = { signal: this.off.signal }
    let down = null
    c.addEventListener('pointerdown', e => { if (e.button) return; c.setPointerCapture(e.pointerId); down = { x: e.clientX, y: e.clientY, moved: 0, holding: !!this.pick(e, [this.grab]) }; if (down.holding) c.style.cursor = 'grabbing' }, o)
    c.addEventListener('pointermove', e => {
      if (down) {
        const dx = e.clientX - down.x, dy = e.clientY - down.y; down.x = e.clientX; down.y = e.clientY; down.moved += abs(dx) + abs(dy)
        if (down.moved > 3) { if (down.holding) h.handle(this.loudness(e.offsetY)); else { h.drag(); this.orbit(dx, dy) } }
        return
      }
      this.mx = e.offsetX / this.w * 2 - 1; this.my = 1 - e.offsetY / this.h * 2
      if (this.pick(e, [this.grab])) { h.hover(null); c.style.cursor = 'grab'; return }
      const id = this.speakerAt(e); h.hover(id); c.style.cursor = id || (!this.selected && this.pick(e, [this.sofa])) ? 'pointer' : ''
    }, o)
    const up = e => { if (!down) return; const d = down; down = null; c.style.cursor = ''; if (e.type === 'pointercancel') return; if (d.holding) { if (d.moved <= 3) h.handle(this.loudness(e.offsetY)) } else if (d.moved <= 3) { const id = this.speakerAt(e); h.click(id, !id && !!this.pick(e, [this.sofa])) } }
    c.addEventListener('pointerup', up, o); c.addEventListener('pointercancel', up, o)
    c.addEventListener('pointerleave', () => { this.mx = this.my = 0; h.hover(null) }, o)
    c.addEventListener('wheel', e => { e.preventDefault(); const d = e.deltaMode ? e.deltaY * 30 : e.deltaY; this.zoom = clamp(this.zoom * exp(clamp(d, -120, 120) * 0.0022 * (e.ctrlKey ? 4 : 1)), 0.6, 1.45) }, { ...o, passive: false })
  }
  pick(e, list) {
    if (list[0] === this.grab && !this.bar.visible) return null
    this.ray.setFromCamera(new THREE.Vector2(e.offsetX / this.w * 2 - 1, 1 - e.offsetY / this.h * 2), this.cam)
    return this.ray.intersectObjects(list, true)[0]
  }
  speakerAt(e) { return this.pick(e, this.targets)?.object.userData.id || null }
  orbit(dx, dy) {
    if (this.selected) { this.turn = clamp(this.turn - dx * 0.007, -1.25, 1.25); this.tilt = clamp(this.tilt + dy * 0.005, -0.35, 0.8) }
    else if (this.mode === 'seat') { this.seatYaw += dx * 0.0045; this.seatPitch = clamp(this.seatPitch + dy * 0.004, -0.6, 1.1) }
    else if (this.mode === 'above') this.yaw -= dx * 0.005
    else { this.yaw = clamp(this.yaw - dx * 0.005, -1, 1); this.pitch = clamp(this.pitch + dy * 0.004, -0.38, 0.55) }
  }
  /** Turns a point on the light bar into loudness: the mark nearest the pointer, so perspective doesn't skew it. */
  loudness(y) {
    let best = 0, gap = Infinity
    for (let dB = -12; dB <= 12; dB += 0.5) { const g = abs(this.project(this.bar.localToWorld(V(0, dB / 24 * BAR, 0))).y - y); if (g < gap) { gap = g; best = dB } }
    return best
  }
  project(v) { const q = v.clone().project(this.cam); return { x: (q.x + 1) / 2 * this.w, y: (1 - q.y) / 2 * this.h, ok: q.z > -1 && q.z < 1 } }

  update(n) {
    const changed = n.selected !== this.selected || n.mode !== this.mode
    if (n.selected && n.selected !== this.selected) { this.rigs[n.selected].pop = 1; this.shock = 0; this.shockAt.set(...positions[n.selected]) }
    if (changed) { this.flight = 0; this.fromEye.copy(this.eye); this.fromLook.copy(this.look); this.turn = this.tilt = 0; this.zoom = 1; if (n.mode !== this.mode) this.seatYaw = this.seatPitch = this.yaw = this.pitch = 0 }
    Object.assign(this, { selected: n.selected, mode: n.mode, hovered: n.hovered, testing: n.testing, open: n.open, calm: n.calm })
    for (const [id, r] of Object.entries(this.rigs)) {
      const lv = n.levels[id]
      r.target = n.testing ? (n.testing === id ? 1 : 0) : n.playing.has(id) ? 0.55 + lv / 26 : 0
      r.fadeGoal = n.selected === id ? 1 : (n.present.has(id) ? 1 : 0.28) * (!n.selected ? 1 : n.open ? 0.18 : 0.55)
      r.openGoal = n.open && n.selected === id ? 1 : 0; r.level = lv
    }
  }
  goals(t) {
    if (this.selected) {
      // Stand on the sofa side of the speaker, offset so it sits left of the tuning panel.
      const id = this.selected, r = this.rigs[id], at = r.at, out = SEAT.clone().add(V(0, 0.1, 0)).sub(at); out.y *= 0.35; out.normalize()
      const a = out.applyAxisAngle(UP, this.turn + (this.calm ? 0 : sin(t * 0.35) * 0.05) + r.open * (at.x < 0 ? -0.55 : 0.55)), right = a.clone().negate().cross(UP).normalize()
      const d = (id === 'FL' || id === 'FR' ? 2.5 : id === 'C' ? 1.9 : 1.75) * this.zoom * (1 + r.open * 0.12), side = d * (this.w > 900 ? 0.27 : 0.1)
      const e = at.clone().addScaledVector(a, d * cos(this.tilt)).addScaledVector(right, side); e.y += 0.22 + sin(this.tilt) * d
      return { eye: e.clamp(V(-3, 0.2, -3.1), V(3, 3.6, 4)), look: at.clone().addScaledVector(right, side), up: UP, fov: 42 }
    }
    if (this.mode === 'seat') {
      const e = SEAT.clone().add(V(0, 0.18, 0)), y = this.seatYaw + this.mx * 0.10, p = this.seatPitch + this.my * 0.06
      return { eye: e, look: e.clone().add(V(sin(y) * cos(p), sin(p), -cos(y) * cos(p))), up: UP, fov: 70 * this.zoom }
    }
    if (this.mode === 'above') { const c = V(sin(this.yaw) * 0.45, 0, -0.75 - cos(this.yaw) * 0.45); return { eye: c.clone().add(V(0, 11 * this.zoom, 0.02)), look: c, up: V(sin(this.yaw), 0, -cos(this.yaw)), fov: 42 } }
    const sway = (this.calm ? 0 : sin(t * 0.16) * 0.08) + this.yaw + this.mx * 0.09, up = 0.47 + this.pitch - this.my * 0.05, c = V(0, 0.95, -0.95)
    // On a narrow window, step back so the side speakers stay in view.
    return { eye: c.clone().add(V(sin(sway) * cos(up), sin(up), cos(sway) * cos(up)).multiplyScalar(7.9 * this.zoom * max(1, 1.45 / this.cam.aspect))), look: c, up: UP, fov: 42 }
  }

  frame(now) {
    const raw = now - this.last; this.last = now
    if (!this.active || document.hidden) return
    const dt = clamp(raw, 0.001, 0.05); this.t += dt; const t = this.t
    this.tune(raw)
    // Real room sound if the mic is on, otherwise a calm idle pulse.
    const m = this.hooks.meter()
    this.bass += ((m ? m.bass : 0.35 + 0.12 * sin(t * 2.1)) - this.bass) * min(1, dt * 14); this.mids += ((m ? m.mids : 0.32 + 0.08 * sin(t * 3.3 + 1)) - this.mids) * min(1, dt * 12)
    this.moveCamera(t, dt)
    this.dim += ((this.selected ? 1 : 0) - this.dim) * min(1, dt * 3)
    for (const [l, i] of this.roomLights) l.intensity = i * (1 - this.dim * 0.5)
    for (const r of Object.values(this.rigs)) this.animate(r, t, dt)
    this.extras(t, dt)
    this.picture.offset.x = -sin(t * 0.05) * 0.12; this.screen.color.setScalar(0.85 + this.mids * 0.35); this.screenLight.intensity = (1.6 + this.mids * 2) * (1 - this.dim * 0.4)
    this.fx.render(dt); this.report()
  }
  /** Keeps it smooth on modest PCs by drawing a little less sharply when frames run late, and sharper again when there's room. */
  tune(raw) {
    if (raw > 0.5) return
    if (raw > 1 / 38) { this.slow++; this.quick = 0 } else { this.slow = max(0, this.slow - 0.5); this.quick++ }
    const best = min(devicePixelRatio, 2)
    if (this.slow > 45 && this.quality > 0.7) { this.quality = max(0.7, this.quality * 0.8); this.slow = 0; this.capped = (this.capped || 0) + 1; this.resize() }
    else if (this.quick > 1200 && this.quality < best && (this.capped || 0) < 3) { this.quality = min(best, this.quality * 1.2); this.quick = 0; this.resize() }
  }
  moveCamera(t, dt) {
    const g = this.goals(t), old = this.eye.clone()
    if (this.flight < 1) {
      this.flight = min(1, this.flight + dt / (this.calm ? 0.45 : 1.35))
      const f = this.flight, u = f * f * f * (f * (f * 6 - 15) + 10), mid = this.fromEye.clone().add(g.eye).multiplyScalar(0.5), span = g.eye.distanceTo(this.fromEye)
      // Sweep through the middle of the room rather than cutting straight across.
      if (!this.calm) { mid.lerp(V(0, 1.9, 0.4), min(0.75, span * 0.16)); mid.y += min(0.5, span * 0.09) }
      this.eye.copy(this.fromEye.clone().lerp(mid, u).lerp(mid.clone().lerp(g.eye, u), u))
      const lu = min(1, u * 1.25); this.look.copy(this.fromLook).lerp(g.look, lu * (2 - lu))
    } else { const k = 1 - exp(-dt * 9); this.eye.lerp(g.eye, k); this.look.lerp(g.look, k) }
    this.up.lerp(g.up, 1 - exp(-dt * 5)).normalize()
    this.fov += (g.fov + (this.calm ? 0 : sin(this.flight * PI) * 9) - this.fov) * (1 - exp(-dt * 6))
    const f = this.look.clone().sub(this.eye); if (f.length() < 0.01) f.set(0, 0, -1)
    const right = f.normalize().clone().cross(this.up).normalize(), slide = this.eye.clone().sub(old).dot(right) / dt
    this.bank += ((this.calm || this.flight >= 1 ? 0 : clamp(slide * 0.018, -0.1, 0.1)) - this.bank) * min(1, dt * 5)
    this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); this.cam.position.copy(this.eye); this.cam.up.copy(this.up).addScaledVector(right, this.bank).normalize(); this.cam.lookAt(this.eye.clone().add(f)); this.cam.updateMatrixWorld()
  }
  animate(r, t, dt) {
    const id = r.s.id, sub = r.s.sub, sel = this.selected === id, hot = this.hovered === id && !this.selected
    r.gain += (r.target - r.gain) * min(1, dt * 6); r.fade += (r.fadeGoal - r.fade) * min(1, dt * 5)
    const e = (sub ? this.bass : this.mids) * (this.testing === id ? 1.6 : 1), g = r.gain
    // Springy wake-up on hover and click
    r.liftV += (((hot ? 1 : 0) - r.lift) * 190 - r.liftV * 15) * dt; r.lift += r.liftV * dt; r.pop *= exp(-dt * 3.2)
    const wob = this.calm ? 0 : sin(r.pop * 16) * r.pop * 0.10, k = 1 + r.lift * 0.09 + wob; r.body.scale.set(k - wob * 1.4, k + wob, k - wob * 1.4)
    // Opening up
    r.open += (r.openGoal - r.open) * min(1, dt * 4.5); const o = r.open, solid = r.fade > 0.99 && o < 0.01
    for (const m of r.mats) {
      const a = r.fade * (m === r.cabinet.material ? 1 - o * 0.84 : m === r.baffle.material ? 1 - o * 0.78 : 1), clear = a < 0.995
      if (m.transparent !== clear) { m.transparent = clear; m.needsUpdate = true }
      m.opacity = a; if (m === r.cabinet.material || m === r.baffle.material) m.depthWrite = solid || o < 0.05
    }
    r.board.visible = o > 0.02
    r.drivers.forEach((d, i) => { d.g.position.copy(d.home); d.g.position.z += o * (0.10 + 0.07 * (i % 3)) + e * g * 0.012 * sin(t * 30); d.back.visible = o > 0.02 })
    for (const c of r.cones) { const q = 1 + e * g * (sub ? 0.13 : 0.08) * (0.6 + 0.4 * sin(t * (sub ? 24 : 40))); c.scale.set(q, 1 + e * g * 0.7, q) }
    r.glow.emissiveIntensity = (g > 0.02 ? 0.25 + g * (0.6 + e * 2) : 0.04) + max(0, r.lift) * 1.2 + r.pop * 2
    r.rings.forEach((w, i) => {
      const ph = (t * (sub ? 0.42 : 0.6) + i / 3 + r.s.tone * 0.09) % 1; w.scale.setScalar(0.5 + ph * (sub ? 2.4 : 1.7)); w.position.z = (sub ? 0.26 : 0.16) + ph * (sub ? 0.75 : 0.6)
      w.material.opacity = min(0.75, (1 - ph) * min(1, ph * 6) * g * (0.10 + e * 0.95)) * (!this.selected ? 1 : sel ? 0.45 * (1 - o) : 0.15); w.visible = w.material.opacity > 0.004
    })
    r.halo.material.opacity += ((sel ? 0.95 : hot ? 0.6 : 0) - r.halo.material.opacity) * min(1, dt * 9); r.halo.visible = r.halo.material.opacity > 0.01
    // Sound travelling to your seat
    const show = sel ? max(0.35, g) : this.selected ? 0 : hot ? max(0.5, g) : this.mode === 'overview' ? 0 : g * 0.8
    r.beamShow += (show - r.beamShow) * min(1, dt * 4)
    r.beam.forEach((p, i) => {
      if (!(p.visible = r.beamShow > 0.01)) return
      const u = (t * (sub ? 0.26 : 0.38) + i / r.beam.length) % 1, arc = sin(u * PI)
      p.position.copy(r.at).lerp(V(SEAT.x, SEAT.y + 0.1, SEAT.z), u); p.position.y += arc * 0.14 + sin(u * 22 - t * 5) * 0.035; p.scale.setScalar((0.6 + e * 1.3) * (0.5 + arc * 0.7))
      p.material.opacity = min(1, arc * 1.5) * r.beamShow * clamp((p.position.distanceTo(this.eye) - 0.5) / 0.9, 0, 1)
    })
  }
  extras(t, dt) {
    const b = this.burst // one burst across the floor after a click
    if (this.shock < 1) { this.shock = min(1, this.shock + dt / 1.1); const q = 1 - this.shock, k = 0.3 + (1 - q ** 3) * 6; b.position.set(this.shockAt.x, 0.03, this.shockAt.z); b.scale.set(k, k, 1); b.material.opacity = this.calm ? 0 : q ** 1.6 * 0.85 } else b.material.opacity = 0
    b.visible = b.material.opacity > 0.005
    this.barFade ??= 0
    const r = this.rigs[this.selected]
    if (!r) { this.barFade *= 1 - min(1, dt * 10); this.key.intensity *= 1 - min(1, dt * 5) }
    else {
      const f = this.look.clone().sub(this.eye).normalize(), right = f.clone().cross(UP).normalize(), goal = r.at.clone().addScaledVector(right, -(r.half + 0.24)).addScaledVector(f, -0.12)
      if (!this.bar.visible || this.flight < 0.5) this.bar.position.copy(goal); else this.bar.position.lerp(goal, min(1, dt * 14))
      this.barFade += ((this.flight > 0.7 ? 1 : 0) - this.barFade) * min(1, dt * 7); this.shown += (r.level - this.shown) * min(1, dt * 14)
      const y = this.shown / 24 * BAR; this.bead.position.y = y; this.fill.position.y = y / 2; this.fill.scale.y = max(0.01, abs(y)); this.bead.scale.setScalar(1 + sin(t * 3.5) * 0.07)
      for (const m of this.marks) m.quaternion.copy(this.cam.quaternion)
      this.key.position.copy(r.at).add(V(0, 1, 0)).addScaledVector(SEAT.clone().sub(r.at), 0.35); this.key.target.position.copy(r.at); this.key.intensity += (9 - this.key.intensity) * min(1, dt * 3)
    }
    this.bar.visible = !!r || this.barFade > 0.02
    for (const m of this.barMats) m.opacity = m.userData.o * this.barFade
    this.bar.updateMatrixWorld()
  }
  /** Tells the labels where things are on screen. */
  report() {
    const tags = {}; for (const [id, r] of Object.entries(this.rigs)) tags[id] = this.project(r.tag)
    const r = this.rigs[this.selected]; let bead = null, parts = []
    if (r && this.flight > 0.75) {
      bead = this.project(this.bead.getWorldPosition(V()))
      if (r.open > 0.6) { let y = -99; parts = r.labels.map(([text, n]) => { const q = this.project(n.getWorldPosition(V())); y = max(q.y, y + 36); return { text, x: q.x, y: q.y, ty: y } }) }
    }
    this.hooks.report(tags, bead, parts)
  }
}

function picture() {
  const c = document.createElement('canvas'); c.width = 1536; c.height = 640; const g = c.getContext('2d'); g.scale(2, 2)
  const sky = g.createLinearGradient(0, 0, 0, 320); [[0, '#080f29'], [0.42, '#1a426b'], [0.60, '#ed8c47'], [1, '#331721']].forEach(s => sky.addColorStop(...s)); g.fillStyle = sky; g.fillRect(0, 0, 768, 320)
  const sun = g.createRadialGradient(500, 178, 0, 500, 178, 150); sun.addColorStop(0, 'rgba(255,230,179,.95)'); sun.addColorStop(1, 'rgba(255,179,102,0)'); g.fillStyle = sun; g.fillRect(0, 0, 768, 320)
  for (const [h, k] of [[110, 0.10], [74, 0.055], [42, 0.02]]) { g.beginPath(); g.moveTo(0, 320); for (let x = 0; x <= 768; x += 8) g.lineTo(x, 320 - (h + sin(x / (30 + h)) * 20 + sin(x / 23 + h) * 7)); g.lineTo(768, 320); g.fillStyle = `rgb(${k * 255},${k * 204},${k * 357})`; g.fill() }
  return c
}
