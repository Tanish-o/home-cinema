import { render } from 'preact'
import { useState, useEffect } from 'preact/hooks'
import { store } from './store.js'
import { Theatre } from './theatre.jsx'
import { AllControls, Live, Presets } from './tabs.jsx'
import { Clarity } from './clarity.jsx'
import { Seats } from './seats.jsx'
import { Icon, Pill, Dial, Choice, Switch, Modal } from './parts.jsx'
const tabs = [['theatre', 'Theatre', 'cube'], ['seats', 'Seats', 'sofa'], ['clarity', 'Clarity', 'voice'], ['all', 'All controls', 'sliders'], ['live', 'Live', 'wave'], ['presets', 'Presets', 'layers']]
const inputs = ['MPLAY', 'BD', 'GAME1', 'SAT/CBL', 'TV', 'AUX1', 'AUX2', 'CD', 'PHONO', 'TUNER', 'NET', 'BT']

function SettingsSheet({ close }) {
  // What is being typed is kept here, so a screen refresh can't put the old text back.
  const [host, setHost] = useState(store.host), [me, setMe] = useState(store.prefs.me)
  return <Modal title="Settings" close={close}>
    <form onSubmit={e => { e.preventDefault(); store.changeHost(host) }}><b class="label">Receiver address</b><div class="row gap"><input value={host} aria-label="Receiver address" spellcheck={false} onInput={e => setHost(e.currentTarget.value)} /><button class="plain go">Connect</button></div><small>The usual name finds it by itself. You can also type its IP address.</small></form>
    <Dial title="Highest volume this app allows" hint="Stops a slip of the mouse from blasting the room." value={store.prefs.cap} min={40} max={80} step={1} format={String} change={v => store.pref('cap', v)} />
    <Switch title="Protect Speaker Preset 2" hint="Blocks sound changes while Preset 2 is selected." on={store.prefs.protect2} change={v => store.pref('protect2', v)} />
    <Switch title="Share presets at home" hint={store.peer ? `Last shared with ${store.peer.name} at ${new Date(store.peer.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.` : 'Swaps presets with Home Cinema on another computer when both are open on your Wi-Fi.'} on={store.prefs.share} change={v => store.pref('share', v)} />
    {store.prefs.share && <label class="row gap"><span style="white-space:nowrap">Your name</span><input value={me} maxLength={24} onInput={e => setMe(e.currentTarget.value)} onChange={e => { const n = e.currentTarget.value.trim() || 'Me'; setMe(n); store.pref('me', n) }} /></label>}
    <div class="row"><button class="link" onClick={() => window.hc.openReceiver()}>Open the receiver's own settings page</button><small>Version {store.version}</small></div>
    <div class="ends"><button class="plain go" onClick={close}>Done</button></div></Modal>
}
function App() {
  const [, tick] = useState(0), [settings, setSettings] = useState(false)
  useEffect(() => { let on = false; const un = store.subscribe(() => { if (!on) { on = true; requestAnimationFrame(() => { on = false; tick(n => n + 1) }) } }); store.start(); return un }, [])
  const tab = store.prefs.tab, r = store.raw, on = r.PW === 'ON', last = store.undoStack.at(-1)
  const go = t => { if (t !== 'theatre') store.selected = null; store.pref('tab', t) }
  if (!store.ready) return null
  return <div class={'app ' + (store.mac ? 'mac' : 'win')}>
    <header class="topbar"><div class="who"><i class={store.connected ? 'ok' : ''} />{store.connected ? 'Marantz Cinema 50' : 'Not connected'}<small>Version {store.version}</small></div>
      <nav>{tabs.map(([id, t, i]) => <button key={id} class={tab === id ? 'on' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}><Icon n={i} size={15} />{t}</button>)}</nav>
      <div class="right"><span>Speaker preset</span><Choice options={[['1', '1'], ['2', '2']]} value={store.preset} change={v => store.selectPreset(v)} /><button class="round" aria-label="Settings" title="Settings" onClick={() => setSettings(true)}><Icon n="gear" size={17} /></button></div></header>
    {store.preset2Locked && <div class="banner"><Icon n="lock" size={14} /><span>Preset 2 is protected, so its sound can't be changed by accident.</span><button class="plain" onClick={() => store.pref('protect2', false)}>Unlock</button></div>}
    {store.update && <div class="banner"><Icon n="ok" size={14} /><span>Version {store.update} is ready. It installs when you close the app.</span><button class="plain" onClick={() => window.hc.installUpdate()}>Restart now</button></div>}
    <main>{tab === 'theatre' ? <Theatre key={store.roomKey} /> : tab === 'seats' ? <Seats /> : tab === 'clarity' ? <Clarity /> : tab === 'all' ? <AllControls /> : tab === 'live' ? <Live /> : <Presets />}
      {!store.connected && <div class="offline"><div class="glass"><Icon n="off" size={42} /><h1>{store.everConnected ? 'Lost the receiver' : 'Looking for your Marantz…'}</h1><p>Check that the receiver is plugged in and on the same Wi-Fi as this computer. If you're asked whether to allow the app on your network, choose Allow.</p><div><Pill strong icon="retry" text="Try again" onClick={() => store.reconnect()} /><Pill icon="network" text="Change address" onClick={() => setSettings(true)} /></div></div></div>}</main>
    <footer inert={!store.connected}>
      <button class={'round big' + (on ? ' lit' : '')} aria-label="Power" title="Turn the receiver on or off" onClick={() => store.set('PW', on ? 'STANDBY' : 'ON')}><Icon n="power" size={18} /></button>
      <select class="input" aria-label="Input" value={r.SI || ''} onChange={e => store.chooseInput(e.currentTarget.value)}>{(inputs.includes(r.SI) || !r.SI ? inputs : [r.SI, ...inputs]).map(c => <option key={c} value={c}>{store.inputName(c)}</option>)}</select>
      <button class={'round big clear' + (store.muted ? ' red' : '')} aria-label={store.muted ? 'Unmute' : 'Mute'} title={store.muted ? 'Unmute' : 'Mute'} onClick={() => store.set('MU', store.muted ? 'OFF' : 'ON')}><Icon n={store.muted ? 'mute' : 'volume'} size={20} /></button>
      <Dial title="Volume" value={store.volume} min={0} max={Math.max(1, store.volumeMax)} format={v => store.muted ? 'Muted' : String(v)} change={v => store.setVolume(v)} />
      <Pill icon="undo" text="Undo" disabled={!last} title={last ? 'Undo ' + last.label : 'Nothing to undo'} onClick={() => store.undo()} /></footer>
    {(store.busy || store.toast) && <div class="toast glass" role="status">{store.busy && <i class="spin" />}{store.busy || store.toast}</div>}
    {settings && <SettingsSheet close={() => setSettings(false)} />}
  </div>
}
render(<App />, document.getElementById('app'))
