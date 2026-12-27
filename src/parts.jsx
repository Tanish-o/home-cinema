import { useState, useRef, useEffect } from 'preact/hooks'
import { Sofa, SlidersVertical, AudioWaveform, Layers, Settings, Power, Volume2, VolumeX, Volume1, Undo2, Lock, Box, ArrowDownToLine, CirclePlay, ChevronLeft, ChevronRight, PackageOpen, Package, X, Play, Square, MessageCircle, Flame, CircleArrowUp, Mic, MicOff, Star, Film, Music2, Gamepad2, Moon, Heart, PartyPopper, RotateCcw, Activity, CircleCheck, WifiOff, House, Speaker, Tv, Sun, Palette, Radio, Ellipsis, Check, ArrowLeftRight, Plus, Minus, FileDown, HardDrive, RefreshCw, Network, Leaf, Sparkles, LogIn, Circle, SunMedium, CircleDot } from 'lucide-preact'
const icons = { sofa: Sofa, sliders: SlidersVertical, wave: AudioWaveform, layers: Layers, gear: Settings, power: Power, volume: Volume2, mute: VolumeX, low: Volume1, undo: Undo2, lock: Lock, cube: Box, above: ArrowDownToLine, tour: CirclePlay, left: ChevronLeft, right: ChevronRight, inside: PackageOpen, close: Package, x: X, play: Play, stop: Square, voice: MessageCircle, flame: Flame, up: CircleArrowUp, mic: Mic, micoff: MicOff, speaker: Speaker, tv: Tv, sun: Sun, palette: Palette, radio: Radio, more: Ellipsis, check: Check, swap: ArrowLeftRight, plus: Plus, minus: Minus, file: FileDown, drive: HardDrive, retry: RefreshCw, network: Network, leaf: Leaf, sparkles: Sparkles, input: LogIn, ok: CircleCheck, off: WifiOff, house: House, circle: Circle, surround: CircleDot, film: Film, music: Music2, party: PartyPopper,
  // Names used inside saved presets, so files move freely between this app and the first Mac app
  'star.fill': Star, 'film.fill': Film, 'music.note': Music2, 'gamecontroller.fill': Gamepad2, 'moon.fill': Moon, 'flame.fill': Flame, 'heart.fill': Heart, 'party.popper.fill': PartyPopper, 'clock.arrow.circlepath': RotateCcw, 'waveform.badge.magnifyingglass': Activity }
export function Icon({ n, size = 16, ...p }) { const I = icons[n] || Star; return <I size={size} strokeWidth={2} aria-hidden="true" {...p} /> }
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

export const Card = ({ title, hint, children, cls = '' }) => <section class={'card ' + cls}>{title && <header><h2>{title}</h2>{hint && <p class="hint">{hint}</p>}</header>}{children}</section>
export const Pill = ({ icon, text, strong, onClick, disabled, title }) => <button class={'pill' + (strong ? ' strong' : '')} onClick={onClick} disabled={disabled} title={title}><Icon n={icon} size={15} />{text}</button>
export const Switch = ({ title, hint, on, change }) => <button class="switch" role="switch" aria-checked={on} onClick={() => change(!on)}><span class="words"><b>{title}</b>{hint && <small>{hint}</small>}</span><i class={on ? 'on' : ''} /></button>
export function Choice({ title, hint, options, value, change, disabled }) {
  const i = options.findIndex(o => o[0] === value)
  return <div class="choice" role="radiogroup" aria-label={title}>{title && <b class="label">{title}</b>}
    <div class={'seg' + (disabled ? ' faded' : '')} style={{ '--n': options.length, '--i': Math.max(0, i) }}>{i >= 0 && <span class="thumb" />}{options.map(([v, l]) => <button key={v} role="radio" aria-checked={v === value} disabled={disabled} onClick={() => change(v)}>{l}</button>)}</div>{hint && <small>{hint}</small>}</div>
}
export const Pick = ({ value, options, change, label }) => <select value={value} aria-label={label} onChange={e => change(+e.currentTarget.value)}>{(options.includes(value) ? options : [value, ...options]).map(o => <option key={o} value={o}>{o} Hz</option>)}</select>

/** Hold a step button to keep going. */
function Step({ icon, act, label }) {
  const t = useRef(), f = useRef(act); f.current = act
  const stop = () => { clearTimeout(t.current); clearInterval(t.current) }
  useEffect(() => stop, [])
  return <button class="step" tabIndex={-1} aria-label={label} onPointerDown={e => { if (e.button) return; f.current(); t.current = setTimeout(() => { t.current = setInterval(() => f.current(), 90) }, 420) }} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}><Icon n={icon} size={13} strokeWidth={3} /></button>
}
const drag = (from, set) => ({
  onPointerDown: e => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); set(true); from(e) },
  onPointerMove: e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) from(e) }, onPointerUp: () => set(false), onPointerCancel: () => set(false)
})
const keys = (value, lo, hi, nudge, change) => e => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (d && !e.metaKey && !e.ctrlKey) { e.preventDefault(); e.stopPropagation(); change(clamp(value + d * nudge, lo, hi)) } }

/** Horizontal slider with a centre mark, step buttons and double-click to reset. */
export function Dial({ title, hint, value, min, max, step = 0.5, nudge = step, zero, teal, format, change, disabled }) {
  const [held, setHeld] = useState(false)
  const snap = v => +clamp(Math.round(v / step) * step, min, max).toFixed(4), part = v => (clamp(v, min, max) - min) / (max - min) * 100, x = part(value), z = part(zero ?? min)
  const from = e => { const r = e.currentTarget.getBoundingClientRect(), v = snap(min + (e.clientX - r.left) / r.width * (max - min)); if (v !== value) change(v) }
  return <div class={'dial' + (teal ? ' teal' : '') + (held ? ' held' : '') + (disabled ? ' faded' : '')} inert={disabled}>
    <div class="row"><b class="label">{title}</b><output>{format(value)}</output></div>
    <div class="line"><Step icon="minus" label={'Lower ' + title} act={() => change(snap(value - nudge))} />
      <div class="track" role="slider" tabIndex={0} aria-label={title} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={format(value)} {...drag(from, setHeld)} onDblClick={() => zero !== undefined && change(zero)} onKeyDown={keys(value, min, max, nudge, v => change(snap(v)))}>
        <span class="rail" /><span class="fill" style={{ left: Math.min(x, z) + '%', width: Math.abs(x - z) + '%' }} />{zero !== undefined && <span class="zero" style={{ left: z + '%' }} />}<span class="knob" style={{ left: x + '%' }} /></div>
      <Step icon="plus" label={'Raise ' + title} act={() => change(snap(value + nudge))} /></div>{hint && <small>{hint}</small>}</div>
}
/** Tall slider, used for the mixer and for tone. */
export function Fader({ value, min, max, nudge = 0.5, change, label, text, marks, cls = '', teal }) {
  const [held, setHeld] = useState(false), pos = v => (max - clamp(v, min, max)) / (max - min) * 100, y = pos(value), z = pos(0)
  const from = e => { const r = e.currentTarget.getBoundingClientRect(); change(clamp(max - (e.clientY - r.top) / r.height * (max - min), min, max)) }
  return <div class={'fader ' + cls + (held ? ' held' : '') + (teal ? ' teal' : '')} role="slider" tabIndex={0} aria-orientation="vertical" aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={text} {...drag(from, setHeld)} onDblClick={() => change(0)} onKeyDown={keys(value, min, max, nudge, change)}>
    <span class="rail" />{marks?.map(m => <span key={m} class={'mark' + (m ? '' : ' mid')} style={{ top: pos(m) + '%' }} />)}<span class="fill" style={{ top: Math.min(y, z) + '%', height: Math.abs(y - z) + '%' }} /><span class="knob" style={{ top: y + '%' }} /></div>
}
export function Modal({ title, children, close, wide }) {
  const ref = useRef()
  useEffect(() => { const d = ref.current; d.showModal(); const c = e => { e.preventDefault(); close() }; d.addEventListener('cancel', c); return () => { d.removeEventListener('cancel', c); d.close() } }, [])
  return <dialog ref={ref} onClick={e => e.target === ref.current && close()} onKeyDown={e => e.stopPropagation()}><div class={'sheet' + (wide ? ' wide' : '')}><h1>{title}</h1>{children}</div></dialog>
}
export const Ask = ({ title, text, yes, act, close, danger }) => <Modal title={title} close={close}><p>{text}</p><div class="ends"><button class="plain" onClick={close}>Cancel</button><button class={'plain go' + (danger ? ' danger' : '')} onClick={() => { close(); act() }}>{yes}</button></div></Modal>
