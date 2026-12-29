import { useState } from 'preact/hooks'
import { store } from './store.js'
import { by } from './models.js'
import { groups, useTones, OwnTone } from './eq.jsx'
import { Icon, Card, Pill, Dial, Choice } from './parts.jsx'
import { Sw, Ch, NowPlaying } from './tabs.jsx'
const dB = v => store.dB(v)

/** One-press starting points. They never touch volume or speaker levels, and one Undo takes the whole thing back. */
const starts = [
  ['Clear speech', 'voice', 'Lifts voices and gently evens out loud and quiet', { PSDEH: 'MED', PSDYNVOL: 'LIT', PSDRC: 'OFF' }],
  ['Full detail', 'sparkles', 'Everything as the film was made, with bright treble', { PSDEH: 'OFF', PSDYNVOL: 'OFF', PSDRC: 'OFF', PSLOM: 'OFF', 'PSCINEMA EQ.': 'OFF', 'PSMULTEQ:': 'FLAT' }],
  ['Late night', 'moon.fill', 'Clear voices, softer bangs, less bass through walls', { PSDEH: 'MED', PSDYNVOL: 'HEV', PSDRC: 'MID', PSLFC: 'ON' }]
]
/** Each slider moves neighbouring tone bands together. The numbers are positions in eqBands. */
const shapes = [
  ['Fullness', 'Raise it if voices sound thin. Lower it if they sound muddy or boomy.', [1, 2]],
  ['Voice clarity', 'The part of the sound that makes words easy to follow.', [5, 6]],
  ['Sparkle', 'Fine detail and air. Lower it if “s” sounds are sharp.', [7, 8]]
]

export function Clarity() {
  const [who, setWho] = useState('C'), ids = groups.find(g => g[0] === who)[2], on = store.eqOn, known = useTones(ids)
  return <div class="page">
    <NowPlaying />
    <Card title="Start here" hint="Pick the closest one, then fine-tune below. Volume and speaker levels stay as they are.">
      <div class="modes">{starts.map(([t, i, h, v]) => { const lit = store.matches(v); return <button key={t} class={lit ? 'on' : ''} aria-pressed={lit} onClick={() => store.applyStart(t, v)}><Icon n={i} size={20} /><b>{t}</b><small>{h}</small></button> })}</div></Card>
    <div class="cols"><div>
      <Card title="Voices">
        <Dial title="Voice loudness" hint="The centre speaker, which plays almost all the voices." value={store.level(by.C)} min={-12} max={12} zero={0} format={dB} change={v => store.setLevel(by.C, v)} />
        <Ch k="PSDEH" label="Dialogue boost" title="Dialogue boost" hint="Lifts speech out of music and effects." options={[['OFF', 'Off'], ['LOW', 'Low'], ['MED', 'Medium'], ['HIGH', 'High']]} /></Card>
      <Card title="Brightness">
        <Ch k="PSMULTEQ:" label="Sound curve" title="Sound curve" disabled={on} hint={on ? 'Off while you use your own fine-tuning.' : 'Crisp keeps the treble bright. Warm softens it.'} options={[['FLAT', 'Crisp'], ['AUDYSSEY', 'Warm'], ['BYP.LR', 'Skip fronts'], ['OFF', 'Off']]} />
        <Sw k="PSCINEMA EQ." label="Cinema treble" title="Soften harsh film treble" hint="For older films that sound too bright." /></Card>
    </div><div>
      <Card title="Fine-tune each speaker" hint="Shape the sound of one group at a time.">
        <OwnTone title="Use my own fine-tuning" />
        {on && <><Choice title="Speakers" options={groups.map(g => [g[0], g[1]])} value={who} change={setWho} />
          {!known && <small>Reading the sound of these speakers from the receiver…</small>}
          {shapes.map(([t, h, bands]) => <Dial key={t} title={t} hint={h} value={store.toneOf(ids, bands) ?? 0} min={-12} max={6} zero={0} format={dB} disabled={!known} change={v => store.shape(ids, bands, v, t)} />)}
          <div><Pill icon="retry" text="Set these speakers back to 0" disabled={!known} onClick={() => store.flatten(ids)} /></div></>}</Card>
      <Card title="Loud and quiet">
        <Ch k="PSDYNVOL" label="Even out loudness" title="Even out loud and quiet" hint="Makes whispers easier to hear without loud scenes jumping out." options={[['OFF', 'Off'], ['LIT', 'Light'], ['MED', 'Medium'], ['HEV', 'Heavy']]} />
        <Ch k="PSDRC" label="Soften loud scenes" title="Soften loud scenes (Dolby and DTS)" options={[['OFF', 'Off'], ['AUTO', 'Auto'], ['LOW', 'Low'], ['MID', 'Mid'], ['HI', 'High']]} /></Card>
    </div></div>
  </div>
}
