import { useState, useEffect } from 'preact/hooks'
import { store } from './store.js'
import { by, eqBands } from './models.js'
import { Card, Pill, Switch, Choice, Fader, Ask } from './parts.jsx'

export const groups = [['C', 'Centre', ['C']], ['F', 'Fronts', ['FL', 'FR']], ['S', 'Surrounds', ['SL', 'SR', 'SBL', 'SBR']], ['H', 'Heights', ['FHL', 'FHR', 'TRL', 'TRR']]]
const everyone = ['A', 'All', groups.flatMap(g => g[2])]

/** Keeps the tone of these speakers up to date with the receiver. Returns true once it is known. */
export function useTones(ids) {
  const on = store.eqOn
  useEffect(() => { if (on && !store.eqSwitching) store.loadMissing(ids) }, [on, ids.join(), store.preset, store.eqSwitching, store.connected])
  return on && ids.some(i => store.eq[i] && store.present(by[i]))
}
/** The receiver can't run its equaliser and its room correction together, so ask before swapping one for the other. */
export function OwnTone({ title }) {
  const [ask, setAsk] = useState(false)
  return <><Switch title={title} hint="Switches off the receiver's room correction in this preset." on={store.eqOn} change={v => v ? setAsk(true) : store.switchEQ(false)} />
    {ask && <Ask title="Use your own fine-tuning?" text="This turns off the receiver's room correction in this preset. You can switch back at any time." yes="Use my own" act={() => store.switchEQ(true)} close={() => setAsk(false)} />}</>
}

export function LiveEQ() {
  const [who, setWho] = useState('A'), list = [everyone, ...groups], ids = list.find(g => g[0] === who)[2], known = useTones(ids)
  return <Card title="Live equaliser" hint="Drag while something is playing and hear the change right away. Double-click a slider to set it to 0.">
    <OwnTone title="Use the equaliser" />
    {store.eqOn && <><Choice title="Speakers" options={list.map(g => [g[0], g[1]])} value={who} change={setWho} />
      <div class={'liveeq' + (known ? '' : ' faded')} inert={!known}>{eqBands.map((b, i) => { const v = store.toneOf(ids, [i]) ?? 0; return <div key={b}><output>{store.dB(v).replace(' dB', '')}</output><Fader value={v} min={-12} max={6} marks={[6, 0, -6, -12]} label={b + ' equaliser'} text={store.dB(v)} teal={i < 2} change={x => store.shape(ids, [i], x, 'Equaliser')} /><span>{b.replace('Hz', ' Hz').replace('k Hz', ' kHz')}</span></div> })}</div>
      <div class="row legend"><span style="color:var(--teal)">Deep bass</span><span style="color:var(--amber)">Voices and music</span><span style="color:var(--red)">Treble and detail</span></div>
      {!known ? <small>Reading the sound of these speakers from the receiver…</small> : <small>{who === 'A' ? 'Moves every speaker by the same amount, so differences between them stay. ' : ''}The subwoofer isn't part of the equaliser.</small>}
      <Pill icon="retry" text="Set these speakers back to 0" disabled={!known} onClick={() => store.flatten(ids)} /></>}</Card>
}
