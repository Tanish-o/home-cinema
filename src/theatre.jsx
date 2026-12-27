import { useState, useRef, useEffect } from 'preact/hooks'
import { store } from './store.js'
import { speakers, by, walk, positions, seat, crossovers, room, eqBands, topPair } from './models.js'
import { Room } from './scene.js'
import { meter } from './meter.js'
import { Icon, Pill, Switch, Dial, Pick, Fader, Ask } from './parts.jsx'
const calmQuery = matchMedia('(prefers-reduced-motion: reduce)')

export function Theatre() {
  const canvas = useRef(), labels = useRef({}), bead = useRef(), partBox = useRef(), scene = useRef()
  const [ui, setUi] = useState({ mode: 'overview', open: false, touring: false, hovered: null }), [broken, setBroken] = useState(false), live = useRef(); live.current = ui
  const tour = useRef(0), put = n => setUi(u => ({ ...u, ...n })), sel = store.selected
  const stopTour = () => { tour.current++; if (live.current.touring) put({ touring: false }) }
  const go = (id, keep) => { if (!keep) stopTour(); put({ open: false }); store.selected = id ? by[id] : null; if (id && store.eqOn) store.loadEQ(by[id]); store.changed() }
  const step = d => { const i = walk.indexOf(store.selected?.id); if (i >= 0) go(walk[(i + d + walk.length) % walk.length]) }
  const startTour = async () => {
    stopTour(); const mine = tour.current; put({ touring: true })
    for (const id of walk) { if (!store.present(by[id])) continue; go(id, true); await new Promise(r => setTimeout(r, 4200)); if (mine !== tour.current) return }
    put({ mode: 'overview', touring: false }); go(null, true)
  }
  useEffect(() => {
    let r
    try {
      r = scene.current = new Room(canvas.current, {
        meter: () => meter.running ? meter : null, hover: id => { if (live.current.hovered !== id) put({ hovered: id }) }, drag: stopTour,
        handle: v => { stopTour(); const s = store.selected; if (s && store.present(s)) store.setLevel(s, v) },
        click: (id, sofa) => { stopTour(); if (id) { if (id === store.selected?.id) put({ open: !live.current.open }); else go(id) } else if (store.selected) go(null); else if (sofa) put({ mode: live.current.mode === 'seat' ? 'overview' : 'seat' }) },
        report: (tags, b, parts) => {
          for (const [id, p] of Object.entries(tags)) { const el = labels.current[id]; if (el) { el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%)`; el.style.visibility = p.ok ? '' : 'hidden' } }
          if (bead.current) { bead.current.style.opacity = b ? 1 : 0; if (b) bead.current.style.transform = `translate(${(b.x - 20).toFixed(1)}px,${b.y.toFixed(1)}px) translate(-100%,-50%)` }
          const box = partBox.current; if (!box) return
          if (box.childElementCount !== parts.length * 2) box.replaceChildren(...parts.flatMap(p => { const l = document.createElement('i'), t = document.createElement('span'); t.textContent = p.text; return [l, t] }))
          parts.forEach((p, i) => { const l = box.children[i * 2], t = box.children[i * 2 + 1], dy = p.ty - p.y; t.textContent = p.text; l.style.transform = `translate(${p.x}px,${p.y}px) rotate(${Math.atan2(dy, 40)}rad)`; l.style.width = Math.hypot(40, dy) + 'px'; t.style.transform = `translate(${p.x + 38}px,${p.ty}px) translateY(-50%)` })
        }
      })
    } catch (e) { console.error(e); setBroken(true) }
    const key = e => {
      if (e.target.closest?.('select,input,dialog')) return
      if (e.key === 'Escape') { if (store.selected) go(null); else put({ mode: 'overview' }) }
      if (store.selected && !e.metaKey && !e.ctrlKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) step(e.key === 'ArrowLeft' ? -1 : 1)
    }
    addEventListener('keydown', key)
    return () => { tour.current++; removeEventListener('keydown', key); r?.dispose() }
  }, [])
  scene.current?.update({ selected: sel?.id || null, mode: ui.mode, hovered: ui.hovered, testing: store.testing?.id || null, open: ui.open && !!sel, calm: calmQuery.matches,
    levels: Object.fromEntries(speakers.map(s => [s.id, store.level(s)])), playing: new Set(speakers.filter(s => store.playing(s)).map(s => s.id)), present: new Set(speakers.filter(s => store.present(s)).map(s => s.id)) })
  const lv = s => store.present(s) ? store.dB(store.level(s)) : 'Off'
  return <div class="theatre">
    <canvas ref={canvas} />
    <div class="vignette" />
    {broken && <div class="nothree"><p>This computer can't show the 3D room. Pick a speaker here instead.</p></div>}
    <div class={'tags' + (sel ? ' away' : '') + (broken ? ' grid' : '')}>{speakers.map(s => <button key={s.id} ref={el => { labels.current[s.id] = el }} class={(ui.hovered === s.id ? 'hot ' : '') + (store.playing(s) ? 'on ' : '') + (s.sub ? 'teal' : '')} tabIndex={sel ? -1 : 0} aria-label={'Open ' + s.name} onPointerEnter={() => put({ hovered: s.id })} onPointerLeave={() => put({ hovered: null })} onClick={() => go(s.id)}><b>{ui.hovered === s.id ? s.name : s.short}</b><span>{lv(s)}</span></button>)}</div>
    {sel && <div class="bead" ref={bead} style={{ opacity: 0 }}>{lv(sel)}</div>}
    <div class="parts" ref={partBox} />
    {!sel && <div class="viewbar glass">
      {[['overview', 'Whole room', 'cube'], ['seat', 'My seat', 'sofa'], ['above', 'From above', 'above']].map(([m, t, i]) => <button key={m} class={ui.mode === m ? 'on' : ''} aria-pressed={ui.mode === m} onClick={() => put({ mode: m })}><Icon n={i} size={15} />{t}</button>)}
      <hr /><button class="tour" onClick={startTour}><Icon n="tour" size={16} />Take a tour</button></div>}
    {!sel && <div class="fixes glass">{[['Clearer voices', 'voice', [['C', 1]]], ['More bass', 'volume', [['SW', 1]]], ['Less boom', 'low', [['SW', -1]]], ['More action', 'flame', [['FL', 1], ['FR', 1], ['SL', 0.5], ['SR', 0.5], ['C', 0.5]]], ['More surround', 'surround', [['SL', 1], ['SR', 1], ['SBL', 1], ['SBR', 1]]], ['More height', 'up', [['FHL', 1], ['FHR', 1], ['TRL', 1], ['TRR', 1]]]].map(([t, i, m]) => <Pill key={t} text={t} icon={i} onClick={() => store.nudge(t, m)} />)}</div>}
    {sel && ui.touring && <div class="stoptour"><Pill strong icon="stop" text="Stop the tour" onClick={() => go(null)} /></div>}
    {sel && <div class="focus"><Map go={go} />
      <div class="glass bar"><small>Drag to look around it. Pull the light bar to change its loudness.</small><div>
        <button class="round" aria-label="Previous speaker" title="Previous speaker" onClick={() => step(-1)}><Icon n="left" /></button>
        <Pill icon={ui.open ? 'close' : 'inside'} text={ui.open ? 'Close it up' : 'Look inside'} onClick={() => { stopTour(); put({ open: !ui.open }) }} /><Pill icon="cube" text="Back to room" onClick={() => go(null)} />
        <button class="round" aria-label="Next speaker" title="Next speaker" onClick={() => step(1)}><Icon n="right" /></button></div></div></div>}
    {sel && <Panel key={sel.id} s={sel} close={() => go(null)} />}
  </div>
}

/** Small map of the room. Click a dot to fly there. */
function Map({ go }) {
  const at = (x, z) => [78 + x * 25, 78 + (z + 1.05) * 28], dot = s => { const p = at(positions[s.id][0], positions[s.id][2]); const out = s.id.startsWith('FH') || (s.id.startsWith('TR') && topPair === 'TR') ? 17 : 0; p[0] += s.id.endsWith('L') ? -out : out; return p }
  const sel = store.selected, [sx, sy] = at(0, seat[2]), d = dot(sel)
  return <div class="map glass"><svg width="156" height="156" aria-hidden="true"><rect x="56" y="14" width="44" height="4" rx="2" fill="rgb(77 212 219 / .7)" /><line x1={d[0]} y1={d[1]} x2={sx} y2={sy} stroke="rgb(255 179 84 / .6)" stroke-width="1.5" stroke-dasharray="3 3" /></svg>
    <span class="seat" style={{ left: sx + 'px', top: sy + 'px' }}><Icon n="sofa" size={16} /></span>
    {speakers.map(s => { const [x, y] = dot(s); return <button key={s.id} title={s.name} aria-label={'Fly to ' + s.name} class={(s === sel ? 'sel ' : '') + (store.playing(s) ? 'on ' : '') + (s.sub ? 'teal' : '')} style={{ left: x + 'px', top: y + 'px' }} onClick={() => go(s.id)} /> })}</div>
}

/** What the calibration microphone heard from this speaker. */
function Measured({ s }) {
  const e = room.speakers[s.id]; if (!e || !(e.hz?.length > 2)) return null
  const W = 312, H = 88, a = Math.log(e.hz[0]), b = Math.log(e.hz.at(-1)), y = v => (22 - Math.min(22, Math.max(-14, v))) / 36 * H, pts = e.hz.map((h, i) => `${((Math.log(h) - a) / (b - a) * W).toFixed(1)},${y(e.db[i]).toFixed(1)}`).join(' ')
  const peak = e.db.indexOf(Math.max(...e.db)), hz = Math.round(e.hz[peak]), tint = s.sub ? 'var(--teal)' : 'var(--amber)'
  const words = 'From your Audyssey file, before room correction. ' + (e.db[peak] >= 6 ? `Your room makes it loudest around ${hz} Hz${hz < 70 ? ', which can sound boomy. ' : '. '}` : 'Fairly even sound. ') + (s.sub ? `Timing distance ${e.distance} m.` : `${e.distance} m from your seat, ${store.dB(e.level)}${e.crossover ? `, bass handover ${e.crossover} Hz.` : '.'}`)
  return <div class="measured"><b class="label">Measured in your room</b>
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="mg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color={tint} stop-opacity=".32" /><stop offset="1" stop-color={tint} stop-opacity="0" /></linearGradient></defs><line x1="0" x2={W} y1={y(0)} y2={y(0)} stroke="rgb(255 255 255 / .22)" stroke-dasharray="3 4" /><polygon points={`0,${H} ${pts} ${W},${H}`} fill="url(#mg)" /><polyline points={pts} pathLength="1" fill="none" stroke={tint} stroke-width="2" stroke-linejoin="round" /></svg>
    <div class="row tiny"><span>Deep</span><span>{s.sub ? 'Upper bass' : 'Sparkle'}</span></div><small>{words}</small></div>
}

function Panel({ s, close }) {
  const [ask, setAsk] = useState(null), here = store.present(s), done = () => setAsk(null)
  const backs = <><Pill strong={!store.backs} icon="power" text={store.backs ? 'Turn off back speakers' : 'Turn on back speakers'} onClick={() => setAsk('backs')} /></>
  return <aside class="panel glass"><div class="scroll">
    <div class="row top"><div><h1>{s.name}</h1><p class="state"><i class={store.playing(s) ? 'on' : ''} />{!here ? 'Turned off in this preset' : store.playing(s) ? 'Receiving sound now' : 'Quiet right now'}</p></div><button class="round" aria-label="Close" onClick={close}><Icon n="x" size={14} /></button></div>
    <p>{s.job}</p>
    {here ? <>
      <Dial title="Loudness" hint="Double-click the bar for 0." value={store.level(s)} min={-12} max={12} zero={0} teal={s.sub} format={v => store.dB(v)} change={v => store.setLevel(s, v)} />
      <Measured s={s} />
      {s.partner && <Switch title="Move left and right together" hint="Keeps the pair balanced." on={store.prefs.linkPairs} change={v => store.pref('linkPairs', v)} />}
      <Pill icon={store.testing === s ? 'stop' : 'play'} strong={store.testing === s} text={store.testing === s ? 'Stop test sound' : 'Play a test sound'} onClick={() => store.testSound(s)} /><hr />
      {s.sub ? <><Switch title="Subwoofer" hint="Turn all deep bass on or off." on={store.raw.PSSWR !== 'OFF'} change={v => store.set('PSSWR', v ? 'ON' : 'OFF', 'Subwoofer')} /><SubControls /></>
        : <div><div class="row"><b class="label">Hand bass to the sub below</b><Pick label="Bass handover" value={store.crossover(s)} options={crossovers} change={v => store.setCrossover(s, v)} /></div><small>Higher sends more bass to the subwoofer. 80 Hz suits most speakers.{s.partner ? ' Shared by the pair.' : ''}</small></div>}
      <Dial teal title={s.sub ? 'Timing distance' : 'Distance from your seat'} hint={s.sub ? 'Audyssey set this so the bass arrives on time. It is normally longer than the real distance.' : "Makes every speaker's sound reach you together. Only the differences between speakers matter, so this can differ from the real distance."} value={store.distance(s)} min={0.3} max={18} step={0.01} nudge={0.05} format={v => v.toFixed(2) + ' m'} change={v => store.setDistance(s, v)} />
      {!s.sub && <><hr /><Switch title="Tone of this speaker" hint="Shape 9 parts of the sound yourself." on={store.eqOn} change={v => v ? setAsk('eq') : store.switchEQ(false)} />{store.eqOn && <Tone s={s} />}</>}
      {s.back && backs}
    </> : <><Measured s={s} /><p>Before turning these two on, check that:</p><ul>{['The amp that powers them is on and turned up', 'It is plugged into SURROUND BACK pre-out on the Marantz', 'The speaker wires are tight at both ends'].map(t => <li key={t}>{t}</li>)}</ul>{backs}</>}
  </div>
    {ask === 'eq' && <Ask title="Use your own tone for each speaker?" text="This turns off the receiver's room correction in this preset, which also helps keep your bass clean. You can switch back at any time." yes="Use my own tone" act={() => store.switchEQ(true)} close={done} />}
    {ask === 'backs' && <Ask title={store.backs ? 'Turn off both back speakers?' : 'Turn on both back speakers?'} text={store.backs ? 'Their sound moves to the side speakers, and room correction becomes available again.' : 'Room correction will switch off until you run Audyssey Setup with the microphone. Make sure the amp that powers these two speakers is on.'} yes={store.backs ? 'Turn off' : 'Turn on'} act={() => store.setBacks(!store.backs)} close={done} />}
  </aside>
}
function Tone({ s }) {
  useEffect(() => { store.loadEQ(s) }, [s.id])
  const c = store.eq[s.id] || Array(9).fill(0)
  return <div class="tone"><div class="bands">{eqBands.map((b, i) => <div key={b}><span class={c[i] ? 'set' : ''}>{c[i]}</span><Fader cls="thin" value={c[i]} min={-12} max={6} label={b + ' tone'} text={store.dB(c[i])} change={v => store.setBand(s, i, v)} /><span>{b.replace('Hz', '')}</span></div>)}</div><div class="row tiny"><span>Deep, boomy</span><span>Voices</span><span>Sparkle, hiss</span></div></div>
}
export function SubControls() {
  return <><Dial teal title="Movie rumble channel" hint="Films carry a separate track just for rumble. 0 plays it in full." value={-(+store.raw.PSLFE || 0)} min={-10} max={0} step={1} zero={0} format={v => store.dB(v)} change={v => store.set('PSLFE', String(Math.abs(v)).padStart(2, '0'), 'Movie rumble')} />
    <div class="row"><div><b class="label">Highest rumble tone</b><small>120 Hz is the film standard.</small></div><Pick label="Highest rumble tone" value={+store.raw.SSLFL || 120} options={crossovers.filter(x => x >= 70)} change={v => store.set('SSLFL', String(v).padStart(3, '0'), 'Highest rumble tone')} /></div></>
}
