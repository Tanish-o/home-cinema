const { contextBridge, ipcRenderer: ipc } = require('electron')
const on = ch => f => ipc.on(ch, (_, v) => f(v))
const ask = ch => (...a) => ipc.invoke(ch, ...a)
contextBridge.exposeInMainWorld('hc', {
  boot: ask('boot'), savePrefs: ask('prefs:save'), savePresets: ask('presets:save'), start: ask('link:start'), saveRoom: ask('room:save'), offer: o => ipc.send('sync:offer', o),
  send: (line, key) => ipc.send('link:send', line, key), get: ask('web:get'), set: ask('web:set'),
  openReceiver: ask('open:receiver'), openMicSettings: ask('open:micsettings'), mic: ask('mic'),
  exportPreset: ask('file:export'), importPreset: ask('file:import'), importAudyssey: ask('file:audyssey'), backup: ask('file:backup'), installUpdate: ask('update:install'),
  onLine: on('line'), onPeer: on('peer'), onState: on('state'), onMenu: on('menu'), onBusy: on('busy'), onUpdate: on('update')
})
