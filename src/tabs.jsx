import { useState, useRef, useEffect } from 'preact/hooks'
import { store } from './store.js'
import { speakers, by, crossovers, number, topName, fitTop } from './models.js'
import { meter, COUNT } from './meter.js'
import { SubControls } from './theatre.jsx'
import { LiveEQ } from './eq.jsx'
import { Icon, Card, Pill, Switch, Dial, Choice, Pick, Fader, Modal, Ask } from './parts.jsx'
const dB = v => store.dB(v), onoff = v => v ? 'ON' : 'OFF'
export const Sw = ({ k, title, hint, label }) => <Switch title={title} hint={hint} on={store.raw[k] === 'ON'} change={v => store.set(k, onoff(v), label)} />
export const Ch = ({ k, label, ...p }) => <Choice {...p} value={store.raw[k] || ''} change={v => store.set(k, v, label)} />

const modes = [['DOLBY DIGITAL', 'Dolby Movie', 'Full surround and height', 'film'], ['DTS SURROUND', 'DTS Movie', 'Another surround style', 'sparkles', 'DTS'], ['AURO3D', 'Auro-3D', 'Tall, airy sound', 'cube', 'Auro'], ['MCH STEREO', 'Party', 'Same music everywhere', 'party'], ['STEREO', 'Stereo', 'Best for most music', 'music'], ['PURE DIRECT', 'Pure', 'Untouched, front speakers', 'leaf']]
const isMode = c => { const m = store.raw.MS || ''; return c === 'DOLBY DIGITAL' ? m.startsWith('DOLBY') && !m.includes('NEURAL') : c === 'DTS SURROUND' ? m.includes('DTS') || m.includes('NEURAL') : c === 'AURO3D' ? m.startsWith('AURO') : m === c }

/** Which preset is playing, with a way to keep or drop what was adjusted. Always the same height, so sliders never jump. */
export function NowPlaying() {
  const id = store.activePreset, p = id && store.presets.find(x => x.id === id); if (!p || store.compareHold) return null
  const moved = store.adjusted(p)
  return <div class="card nowplaying"><span class="badge"><Icon n={p.icon} size={18} /></span><div><b>{p.name}</b><small>{moved ? 'Adjusted, not saved yet' : 'Playing as saved'}</small></div>
    <Pill strong icon="check" text="Save changes" disabled={!moved} onClick={() => store.saveChanges(p)} /><Pill icon="retry" text="Back to saved" disabled={!moved} onClick={() => store.apply(p)} /></div>
}
export function AllControls() {
  const r = store.raw, tone = r['PSTONE CTRL'] === 'ON'
  return <div class="page">
    <NowPlaying />
    <Card title="Speaker mixer" hint="Drag any fader. Double-click one to set it to 0. A lit dot means sound is going to that speaker now.">
      <div class="mixer">{speakers.map(s => { const v = store.level(s), here = store.present(s); return <div key={s.id} class={(here ? '' : 'faded ') + (s.sub ? 'teal' : '')} inert={!here} title={here ? s.job : 'Turned off in this preset'}><output>{dB(v).replace(' dB', '')}</output><Fader value={v} min={-12} max={12} marks={[12, 6, 0, -6, -12]} label={s.name} text={dB(v)} teal={s.sub} change={x => store.setLevel(s, x)} /><i class={'lamp' + (store.playing(s) ? ' on' : '')} /><span>{s.short}</span></div> })}</div>
      <Switch title="Move left and right together" on={store.prefs.linkPairs} change={v => store.pref('linkPairs', v)} /></Card>
    <div class="cols"><div>
      <Card title="Room correction" hint="Uses the Audyssey measurements of your room to even out the sound.">
        <Ch k="PSMULTEQ:" label="Sound curve" title="Sound curve" disabled={store.eqOn} hint={store.eqOn ? "Off while you're using your own speaker tone." : 'Crisp keeps the treble bright. Warm softens it.'} options={[['FLAT', 'Crisp'], ['AUDYSSEY', 'Warm'], ['BYP.LR', 'Skip fronts'], ['OFF', 'Off']]} />
        <Sw k="PSDYNEQ" label="Fuller sound" title="Fuller sound at low volume" hint="Adds bass and surround when you listen quietly." />
        {r.PSDYNEQ === 'ON' && <Ch k="PSREFLEV" label="Fuller sound amount" title="How much to add" options={[['0', 'Most'], ['5', 'More'], ['10', 'Less'], ['15', 'Least']]} />}
        <Ch k="PSDYNVOL" label="Even out loudness" title="Even out loud and quiet" hint="Off gives action scenes their full impact. Heavy is good late at night." options={[['OFF', 'Off'], ['LIT', 'Light'], ['MED', 'Medium'], ['HEV', 'Heavy']]} />
        <Sw k="PSLFC" label="Bass containment" title="Keep bass inside the room" hint="Reduces bass that travels through walls to neighbours." />
        {r.PSLFC === 'ON' && <Dial title="Containment strength" value={(+(r.PSCNTAMT ?? 3)) + 1} min={1} max={7} step={1} format={String} change={v => store.set('PSCNTAMT', String(v - 1).padStart(2, '0'), 'Containment')} />}
      </Card>
      <Card title="Voices" hint="Dialogue boost applies to both speaker presets.">
        <Ch k="PSDEH" label="Dialogue boost" title="Dialogue boost" hint="Lifts speech out of music and effects." options={[['OFF', 'Off'], ['LOW', 'Low'], ['MED', 'Medium'], ['HIGH', 'High']]} />
        <Dial title="Centre speaker" value={store.level(by.C)} min={-12} max={12} zero={0} format={dB} change={v => store.setLevel(by.C, v)} /></Card>
      <Card title="Overall tone" hint="Applies to both speaker presets. Works when “Fuller sound” is off.">
        <Sw k="PSTONE CTRL" label="Tone control" title="Tone control" hint="Turn on to use the two sliders below." />
        <Dial teal disabled={!tone} title="Bass" value={(+r.PSBAS || 50) - 50} min={-6} max={6} step={1} zero={0} format={dB} change={v => store.set('PSBAS', String(v + 50), 'Bass')} />
        <Dial disabled={!tone} title="Treble" hint="Turn this down if “s” sounds are sharp." value={(+r.PSTRE || 50) - 50} min={-6} max={6} step={1} zero={0} format={dB} change={v => store.set('PSTRE', String(v + 50), 'Treble')} /></Card>
    </div><div>
      <Card title="Listening style" hint={`Now playing in ${r.SYSMI || '–'}. Greyed styles don't work with this soundtrack.`}>
        <div class="modes">{modes.map(([c, n, h, i, need]) => <button key={c} class={isMode(c) ? 'on' : ''} aria-pressed={isMode(c)} disabled={need && ![...store.modeNames].some(m => m.includes(need))} onClick={() => store.chooseMode(c)}><Icon n={i} size={20} /><b>{n}</b><small>{h}</small></button>)}</div>
        <Ch k="PSDRC" label="Soften loud scenes" title="Soften loud scenes (Dolby and DTS)" hint="Off is best for films." options={[['OFF', 'Off'], ['AUTO', 'Auto'], ['LOW', 'Low'], ['MID', 'Mid'], ['HI', 'High']]} />
        <Sw k="PSLOM" label="Steady loudness" title="Steady loudness (Dolby)" hint="Keeps different films at a similar loudness." />
        <Sw k="PSCINEMA EQ." label="Cinema treble" title="Soften harsh film treble" hint="For older films that sound too bright." /></Card>
      <Card title="Bass"><Dial teal title="Subwoofer" value={store.level(by.SW)} min={-12} max={12} zero={0} format={dB} change={v => store.setLevel(by.SW, v)} /><SubControls /></Card>
      <Card title="Bass handover" hint="Below this tone, the subwoofer takes over from each speaker.">{[['FL', 'Fronts'], ['C', 'Centre'], ['SL', 'Surrounds'], ['SBL', 'Backs'], ['FHL', 'Front heights'], ['TRL', topName()]].filter(([i]) => store.present(by[i])).map(([i, n]) => <div key={i} class="row"><span>{n}</span><Pick label={n + ' bass handover'} value={store.crossover(by[i])} options={crossovers} change={v => store.setCrossover(by[i], v)} /></div>)}</Card>
      <Card title="Receiver">
        <Dial teal title="Lip sync delay" hint="Raise this if voices come before the lips move." value={+r.PSDELAY || 0} min={0} max={500} step={1} nudge={5} format={v => v + ' ms'} change={v => store.set('PSDELAY', String(v).padStart(3, '0'))} />
        <Ch k="ECO" title="Power saving" hint="Off gives the amp full power at all times." options={[['OFF', 'Off'], ['AUTO', 'Auto'], ['ON', 'On']]} />
        <Ch k="SLP" title="Sleep timer" options={[['OFF', 'Off'], ['030', '30 min'], ['060', '1 h'], ['090', '1½ h'], ['120', '2 h']]} /></Card>
    </div></div>
    <Card title="Distances" hint="How far each speaker is from your seat. Audyssey measured these, so change them only if you move a speaker."><div class="three">{speakers.filter(s => store.present(s)).map(s => <Dial key={s.id} teal title={s.name} value={store.distance(s)} min={0.3} max={18} step={0.01} nudge={0.05} format={v => v.toFixed(2) + ' m'} change={v => store.setDistance(s, v)} />)}</div></Card>
  </div>
}

function Spectrum() {
  const a = useRef(), b = useRef()
  useEffect(() => {
    let id; const col = ['#4dd4db', '#ffb354', '#ff6b61']
    const size = c => { const k = devicePixelRatio, w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * k) || c.height !== Math.round(h * k)) { c.width = Math.round(w * k); c.height = Math.round(h * k) } const g = c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h); return [g, w, h] }
    const draw = () => {
      if (!a.current || !b.current) return; id = requestAnimationFrame(draw); let [g, w, h] = size(a.current); const s = w / COUNT
      for (let i = 0; i < COUNT; i++) { const v = Math.max(3, meter.bands[i] * h), c = col[i < 16 ? 0 : i < 34 ? 1 : 2], q = g.createLinearGradient(0, h - v, 0, h); q.addColorStop(0, c); q.addColorStop(1, c + '55'); g.fillStyle = q; g.beginPath(); g.roundRect(i * s + 2, h - v, s - 4, v, 3); g.fill(); g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(i * s + 2, h - meter.peaks[i] * h - 2, s - 4, 2) }
      ;[g, w, h] = size(b.current); g.beginPath(); meter.history.forEach((v, i) => g.lineTo(w * i / 159, h * (1 - v))); g.strokeStyle = col[1]; g.lineWidth = 2; g.stroke(); g.lineTo(w, h); g.lineTo(0, h); const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(255,179,84,.3)'); q.addColorStop(1, 'transparent'); g.fillStyle = q; g.fill()
    }; draw(); return () => cancelAnimationFrame(id)
  }, [])
  return <><canvas ref={a} class="spec" /><div class="row legend"><span style="color:var(--teal)">Deep bass</span><span style="color:var(--amber)">Voices and music</span><span style="color:var(--red)">Treble and detail</span></div><canvas ref={b} class="hist" /><div class="row"><small>Loudness over the last few seconds</small><Pill icon="micoff" text="Stop listening" onClick={() => { meter.stop(); store.changed() }} /></div></>
}
export function Live() {
  const r = store.raw, facts = [['Listening to', store.inputName(r.SI), 'input'], ['Soundtrack', r.SYSDA || '–', 'wave'], ['Playing as', r.SYSMI || '–', 'speaker'], ['Volume', store.muted ? 'Muted' : store.volumeText, 'volume'], ['Speakers playing', `${speakers.filter(s => store.playing(s)).length} of ${speakers.length}`, 'radio'], ['Picture', store.video.resolution, 'tv'], ['Colour', store.video.hdr, 'sun'], ['Colour depth', store.video.depth, 'palette']]
  const clock = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  return <div class="page">
    <div class="facts">{facts.map(([t, v, i]) => <div key={t} class="card fact"><Icon n={i} size={21} /><div><small>{t}</small><b title={v}>{v}</b></div></div>)}</div>
    <NowPlaying /><LiveEQ />
    <Card title="What your room sounds like now" hint="Heard through this computer's microphone, so talking and noise nearby show up too. Nothing is recorded.">
      {meter.running ? <Spectrum /> : <div class="micoff"><Icon n="mic" size={36} /><p>{meter.denied ? 'Microphone access is off. Turn it on, then start again.' : meter.missing ? "This computer doesn't have a microphone the app can use." : 'Let the app hear the room to see bass, voices and treble move live.'}</p><div>{meter.denied && <Pill icon="gear" text="Open microphone settings" onClick={() => window.hc.openMicSettings()} />}<Pill strong icon="mic" text="Start live view" onClick={() => meter.start(() => store.changed())} /></div></div>}</Card>
    <div class="cols live"><Card title="Speakers" hint="Lit means the receiver is sending it sound."><div class="lamps">{speakers.map(s => { const on = store.playing(s); return <div key={s.id} class={(on ? 'on ' : '') + (s.sub ? 'teal' : '')}><Icon n="speaker" size={18} /><div><b>{s.short}</b><small>{!store.present(s) ? 'Off' : on ? dB(store.level(s)) : 'Quiet'}</small></div></div> })}</div></Card>
      <Card title="What just happened"><ul class="log">{store.log.slice(0, 9).map(e => <li key={e.id}><Icon n={e.icon} size={14} /><span>{e.text}</span><time>{clock(e.time)}</time></li>)}</ul></Card></div>
  </div>
}

/** What an Audyssey file would change, next to what the receiver has now. */
export function AudysseySheet({ a }) {
  const cell = (now, next, f) => next === undefined ? <td class="same">–</td> : <td class={store.connected && f(now) === f(next) ? 'same' : ''}>{store.connected && f(now) !== f(next) && <s>{f(now)}</s>}{f(next)}</td>
  const m = v => v.toFixed(2) + ' m', hz = v => v + ' Hz', close = () => store.closeAudyssey()
  return <Modal title="Audyssey file" close={close} wide>
    <p class="file">{a.name}</p>
    {a.otherModel && <p class="warn">This file was made for a {a.otherModel}, not your receiver.</p>}
    {a.moved && <p class="warn">The file calls the overhead pair {a.moved}. It will go to your {a.topName} speakers.</p>}
    {a.settings ? <table><thead><tr><th>Speaker</th><th>Loudness</th><th>Distance</th><th>Bass handover</th></tr></thead><tbody>{a.rows.map(x => <tr key={x.s.id} class={store.present(x.s) ? '' : 'faded'}><td>{x.s.name}</td>{cell(store.level(x.s), x.level, dB)}{cell(store.distance(x.s), x.distance, m)}{x.s.cross ? cell(store.crossover(x.s), x.crossover, hz) : <td class="same">–</td>}</tr>)}</tbody></table>
      : <p>This file has room measurements but no speaker settings, so the sound won't change.</p>}
    {a.rows.some(x => x.cut) && <small>Loudness beyond 12 dB was brought down to what the receiver allows.</small>}
    <small>{a.curves ? 'Its room measurements will show in Theatre. ' : 'It has no room measurements to show. '}{a.settings && "Audyssey's own correction filters stay as they are: only the Audyssey app can send those to the receiver."}</small>
    <div class="ends"><button class="plain" onClick={close}>Cancel</button>{a.settings ? <><button class="plain" onClick={() => store.keepAudyssey(false)}>Save as a preset</button><button class="plain go" onClick={() => store.keepAudyssey(true)}>Save and use now</button></> : <button class="plain go" onClick={() => store.keepAudyssey(false)}>Add measurements</button>}</div></Modal>
}

const choices = ['star.fill', 'film.fill', 'music.note', 'gamecontroller.fill', 'moon.fill', 'flame.fill', 'heart.fill', 'party.popper.fill'], iconWords = ['Star', 'Film', 'Music', 'Games', 'Night', 'Action', 'Heart', 'Party']
export function Presets() {
  const [dlg, setDlg] = useState(null), [name, setName] = useState(''), [icon, setIcon] = useState(choices[0]), [menu, setMenu] = useState(null), close = () => setDlg(null), same = dlg === 'new' ? store.named(name) : undefined, active = store.activePreset
  useEffect(() => { if (!menu) return; const f = e => { if (!e.target.closest('.more') || e.key === 'Escape') setMenu(null) }; addEventListener('pointerdown', f); addEventListener('keydown', f); return () => { removeEventListener('pointerdown', f); removeEventListener('keydown', f) } }, [menu])
  const field = <input autoFocus value={name} maxLength={60} placeholder="Name, for example Movie night" aria-label="Preset name" onInput={e => setName(e.currentTarget.value)} />
  return <div class="page">
    <div class="actions"><Pill strong icon="plus" text="Save the current sound" onClick={() => { setName(''); setDlg('new') }} /><Pill icon="file" text="Add from a file" onClick={() => store.importPreset()} /><Pill icon="wave" text="Add an Audyssey file" title="An .ady file from the Audyssey MultEQ Editor app" onClick={() => store.openAudyssey()} /><span /><Pill icon="drive" text="Back up the whole receiver" onClick={() => store.backup()} /></div>
    <div class="presets">{store.presets.map(p => {
      const on = p.id === active, act = f => () => { setMenu(null); f() }
      return <section key={p.id} class={'card preset' + (on ? ' on' : '')} aria-current={on ? 'true' : undefined}>
        <div class="head"><span class="badge"><Icon n={p.icon} size={20} /></span><div><h2>{p.name}</h2><small>{store.changedByYou(p) && <em>Changed by you. </em>}{p.note}</small></div>
          <div class="more"><button class="round" aria-label={'More for ' + p.name} aria-expanded={menu === p.id} onClick={() => setMenu(menu === p.id ? null : p.id)}><Icon n="more" /></button>
            {menu === p.id && <div class="menu">{!p.builtIn && <><button onClick={act(() => setDlg({ over: p }))}>Replace with the current sound…</button><button onClick={act(() => { setName(p.name); setDlg({ rename: p }) })}>Rename…</button></>}{store.changedByYou(p) && <button onClick={act(() => setDlg({ reset: p }))}>Reset to default…</button>}<button onClick={act(() => store.exportPreset(p))}>Save as a file…</button>{!p.builtIn && <><hr /><button class="danger" onClick={act(() => setDlg({ del: p }))}>Delete…</button></>}</div>}</div></div>
        <div class="shape" aria-hidden="true">{speakers.filter(s => !s.back).map(s => { const n = number(fitTop(p.tuning.values)[s.level]), v = n === null ? 0 : n - 50; return <span key={s.id} class={s.sub ? 'teal' : ''} title={`${s.name} ${dB(v)}`}><i class={v < 0 ? 'low' : ''} style={{ height: Math.min(20, Math.abs(v) * 2.4) + 'px' }} /></span> })}</div>
        <div class="btns"><Pill strong={on} icon={on ? 'check' : 'play'} text={on ? 'Playing' : 'Use this'} onClick={() => !on && store.apply(p)} />{on && !store.compareHold && store.adjusted(p) && <><Pill icon="ok" text="Save changes" onClick={() => store.saveChanges(p)} /><Pill icon="retry" text="Back to saved" title="Something was adjusted since you chose this preset" onClick={() => store.apply(p)} /></>}{(!on || store.compareHold) && <Pill icon="swap" text={store.compareHold ? 'Back to mine' : 'Compare'} onClick={() => store.compare(p)} />}</div></section>
    })}</div>
    {!store.presets.length && <div class="card micoff"><Icon n="layers" size={36} /><p>No presets yet. Open Home Cinema on the other computer at home and its presets will appear here, or save the current sound.</p></div>}
    <small>A sound preset stores loudness, bass handover, distances, room correction and tone. Volume and input stay as they are. A preset saved in Stereo also switches to Stereo.</small>
    {store.audyssey && <AudysseySheet a={store.audyssey} />}
    {dlg === 'new' && <Modal title="Save the current sound" close={close}><form onSubmit={e => { e.preventDefault(); if (same?.builtIn) return; store.savePreset(name, icon); close() }}>{field}{same && <small class="warn">{same.builtIn ? 'That name belongs to a preset that comes with the app. Please choose another.' : `You already have “${same.name}”. Saving replaces it with the current sound.`}</small>}<div class="iconpick">{choices.map((i, n) => <button type="button" key={i} class={i === icon ? 'on' : ''} aria-label={iconWords[n]} aria-pressed={i === icon} onClick={() => setIcon(i)}><Icon n={i} /></button>)}</div><div class="ends"><button type="button" class="plain" onClick={close}>Cancel</button><button class="plain go" disabled={same?.builtIn}>{same && !same.builtIn ? 'Replace' : 'Save'}</button></div></form></Modal>}
    {dlg?.rename && <Modal title="Rename preset" close={close}><form onSubmit={e => { e.preventDefault(); store.rename(dlg.rename, name); close() }}>{field}<div class="ends"><button type="button" class="plain" onClick={close}>Cancel</button><button class="plain go">Rename</button></div></form></Modal>}
    {dlg?.over && <Ask title={`Replace “${dlg.over.name}”?`} text="It will hold the sound that's playing now. “Reset to default” in its menu brings back how it first was." yes="Replace" act={() => store.overwrite(dlg.over)} close={close} />}
    {dlg?.reset && <Ask title={`Reset “${dlg.reset.name}”?`} text="It goes back to how it first was. The changes you saved in it will be gone." yes="Reset" act={() => store.resetPreset(dlg.reset)} close={close} />}
    {dlg?.del && <Ask danger title={`Delete “${dlg.del.name}”?`} text="This can't be undone. The sound playing now won't change." yes="Delete" act={() => store.remove(dlg.del)} close={close} />}
  </div>
}
