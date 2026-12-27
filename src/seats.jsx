import { store } from './store.js'
import { speakers } from './models.js'
import { micAt, COUNT } from './seats.js'
import { Icon, Card, Pill, Switch, Dial, Choice } from './parts.jsx'
const dB = v => store.dB(v), off = v => v < 0.75 ? 'Balanced' : `±${v.toFixed(1)} dB`
const names = ['Seat 1', 'Seat 2', 'Seat 3', 'Seat 4'], everyone = [0, 1, 2, 3]

export function Seats() {
  const s = store.seat, plan = store.seatPlan(), { gap, mic } = store.prefs.room4, end = (COUNT - 1) / 2 * gap, ready = store.seatsReady
  const spot = s.spot, active = spot !== null || s.sel.length > 0, pick = (sel, label) => store.setSeats({ sel, spot: null }, label)
  const toggle = i => pick(s.sel.includes(i) ? s.sel.filter(x => x !== i) : [...s.sel, i].sort(), 'Seats')
  const middle = s.sel.length ? s.sel.reduce((a, i) => a + (i - (COUNT - 1) / 2) * gap, 0) / s.sel.length : micAt(gap, mic)
  const bothEnds = spot === null && s.sel.includes(0) && s.sel.includes(3)
  const changes = speakers.filter(x => plan.level[x.id] || Math.abs(plan.metres[x.id] || 0) >= 0.05)
  return <div class="page">
    <Card title="Who's watching?" hint={`Choose the seats in use, left to right as you face the screen. Remembered for Speaker Preset ${store.preset}, and it stays in place when you change sound preset.`}>
      <div class={'seats' + (ready ? '' : ' faded')} inert={!ready}><div class="tvline"><Icon n="tv" size={15} />Screen</div>
        <div class="seatrow">{names.map((n, i) => { const on = spot === null && s.sel.includes(i); return <button key={n} class={on ? 'on' : ''} aria-pressed={on} aria-label={n} onClick={() => toggle(i)}><Icon n="sofa" size={30} /><b>{n}</b><small>{off(active ? plan.after[i] : plan.before[i])}</small></button> })}</div></div>
      <div class="btns"><Pill icon="party" text="Everyone" strong={spot === null && s.sel.length === COUNT} disabled={!ready} onClick={() => pick(everyone, 'Everyone')} /><Pill icon="house" text="Main seat (as Audyssey measured)" strong={!active} disabled={!ready} onClick={() => pick([], 'Main seat')} /></div>
      <small>{!ready ? 'Waiting for the receiver to say how the speakers are set.' : bothEnds ? "With people at both ends, this is the fairest shared balance. The end seats still sit closer to one side's speakers, and no setting can change that for both ends at once." : 'The number under each seat shows how uneven the speakers are there. It is worked out from distances, so trust your ears too.'}</small></Card>
    <div class="cols"><div>
      <Card title="Faders">
        <Dial title="Listening spot" hint="Slide the best-sounding spot along the row. Choosing seats sets it for you." disabled={!ready} value={spot ?? middle} min={-end} max={end} step={0.05} zero={micAt(gap, mic)} format={v => Math.abs(v) < 0.03 ? 'Middle of the row' : `${Math.abs(v).toFixed(2)} m ${v < 0 ? 'left' : 'right'}`} change={v => store.setSeats({ spot: v }, 'Listening spot')} />
        <Dial title="Front to back" hint="Left brings the front speakers forward. Right brings up the sound around and behind you. Voices stay put." disabled={!ready} value={s.front} min={-6} max={6} step={1} zero={0} format={v => v ? `${Math.abs(v)} ${v < 0 ? 'front' : 'back'}` : 'Even'} change={v => store.setSeats({ front: v }, 'Front to back')} />
        <Dial title="Atmos height effects" hint="Loudness of the height and overhead speakers, on top of the seat balance." disabled={!ready} value={s.height} min={-6} max={6} step={0.5} zero={0} format={dB} change={v => store.setSeats({ height: v }, 'Height effects')} />
        <Switch title="Match timing too" hint="Also adjusts speaker distances, so sounds from every speaker reach the chosen seats together." on={s.timing} change={v => ready && store.setSeats({ timing: v }, 'Seat timing')} /></Card>
    </div><div>
      <Card title="What it changes" hint="Added on top of your own sound. The subwoofer and voices aren't changed.">
        {changes.length ? <div class="changes">{changes.map(x => <div key={x.id} class="row"><span>{x.name}</span><b>{plan.level[x.id] ? dB(plan.level[x.id]) : '–'}</b><small>{s.timing && Math.abs(plan.metres[x.id]) >= 0.05 ? (plan.metres[x.id] > 0 ? '+' : '−') + Math.abs(plan.metres[x.id]).toFixed(2) + ' m' : ''}</small></div>)}</div> : <p class="hint">Nothing. You're hearing the sound just as it was set up.</p>}
        <div><Pill icon="retry" text="Turn off seat changes" disabled={!ready || !store.seatOn} onClick={() => store.setSeats({ sel: [], spot: null, front: 0, height: 0 }, 'Seat changes off')} /></div></Card>
      <Card title="Your row of seats">
        <Dial teal title="Space between seats" hint="From the middle of one seat to the middle of the next." disabled={!ready} value={gap} min={0.5} max={1.2} step={0.05} format={v => Math.round(v * 100) + ' cm'} change={v => store.setRow({ gap: v })} />
        <Choice title="Where the Audyssey microphone stood first" options={[[1, 'Seat 2'], ['M', 'Middle'], [2, 'Seat 3']]} value={mic} disabled={!ready} change={v => store.setRow({ mic: v })} /></Card>
    </div></div>
  </div>
}
