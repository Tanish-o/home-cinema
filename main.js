// The part that runs behind the window: receiver connection, files and updates. Works the same on Mac and Windows.
const { app, BrowserWindow, ipcMain, dialog, shell, session, Menu, systemPreferences } = require('electron')
const fs = require('fs'), path = require('path'), os = require('os')
const { ReceiverLink, web, fullBackup, discover } = require('./receiver')
const { Sync } = require('./sync')
const { readAudyssey } = require('./audyssey')

const mac = process.platform === 'darwin'
if (process.env.HOMECINEMA_DATA) app.setPath('userData', process.env.HOMECINEMA_DATA)
if (!app.requestSingleInstanceLock()) app.quit()
let win
const link = new ReceiverLink()
const dir = () => app.getPath('userData')
const prefsFile = () => path.join(dir(), 'settings.json'), presetsFile = () => path.join(dir(), 'presets.json'), roomFile = () => path.join(dir(), 'room.json')
const readJSON = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')) } catch { return null } }
/** Write to a side file first, so a power cut can never leave half a file. */
function writeSafe(f, data) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', data); fs.renameSync(f + '.tmp', f) }
const tell = (ch, v) => { if (win && !win.isDestroyed()) win.webContents.send(ch, v) }

function loadPresets() {
  const f = presetsFile()
  if (!fs.existsSync(f)) return []
  const p = readJSON(f)
  if (Array.isArray(p)) return p
  fs.copyFileSync(f, path.join(dir(), `presets.damaged-${Date.now()}.json`))
  return []
}

function createWindow() {
  win = new BrowserWindow({
    width: 1380, height: 880, minWidth: 1080, minHeight: 700, backgroundColor: '#0b0a0b', show: false, title: 'Home Cinema',
    titleBarStyle: 'hidden', trafficLightPosition: { x: 18, y: 21 },
    ...(mac ? {} : { titleBarOverlay: { color: '#0b0a0b', symbolColor: '#ffffff', height: 58 } }),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false }
  })
  win.once('ready-to-show', () => win.show())
  win.loadFile(path.join(__dirname, 'ui', 'index.html'))
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', e => e.preventDefault())
  win.on('closed', () => { win = null; link.stop() })
}

function menu() {
  const act = (label, accelerator, id) => ({ label, accelerator, click: () => tell('menu', id) })
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ role: 'appMenu' }] : []),
    { label: 'Edit', submenu: [act('Undo Sound Change', 'CmdOrCtrl+Z', 'undo'), { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: 'Sound', submenu: [act('Volume Up', 'CmdOrCtrl+Up', 'up'), act('Volume Down', 'CmdOrCtrl+Down', 'down'), act('Mute', 'CmdOrCtrl+Shift+M', 'mute')] },
    { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'togglefullscreen' }, { role: 'close' }] }
  ]))
}

/** Automatic updates: looks when the app opens and every hour, and installs when it closes. Only for the installed app. */
function updates() {
  if (!app.isPackaged) return
  const every = check => { check(); setInterval(check, 3600 * 1000) }
  if (mac) {
    const { fetchUpdate, swapAfterExit } = require('./update-mac'), target = path.resolve(app.getPath('exe'), '../../..')
    let ready = null, reopen = false, busy = false
    ipcMain.handle('update:install', () => { reopen = true; app.quit() })
    app.on('quit', () => { if (ready) swapAfterExit({ pid: process.pid, app: ready.app, target, reopen }) })
    return every(async () => {
      if (busy) return
      busy = true
      try {
        const u = await fetchUpdate({ base: 'https://github.com/Tanish-o/home-cinema/releases/latest/download', version: ready?.version || app.getVersion(), dir: path.join(dir(), 'update') })
        if (u) { ready = u; tell('update', u.version) }
      } catch {} finally { busy = false }
    })
  }
  const { autoUpdater } = require('electron-updater')
  autoUpdater.autoDownload = true; autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.on('update-downloaded', i => tell('update', i.version))
  autoUpdater.on('error', () => {})
  ipcMain.handle('update:install', () => autoUpdater.quitAndInstall(true, true))
  every(() => autoUpdater.checkForUpdates().catch(() => {}))
}

const goodHost = h => typeof h === 'string' && /^[A-Za-z0-9.-]{1,120}$/.test(h)
let host = ''
ipcMain.handle('boot', () => ({ prefs: readJSON(prefsFile()) || {}, presets: loadPresets(), room: readJSON(roomFile()), user: os.userInfo().username, mac, version: app.getVersion(), hostOverride: process.env.HOMECINEMA_HOST || null }))
ipcMain.handle('prefs:save', (_, p) => writeSafe(prefsFile(), JSON.stringify(p)))
ipcMain.handle('presets:save', (_, p) => { if (Array.isArray(p)) writeSafe(presetsFile(), JSON.stringify(p)) })
/** Your room's measurements and original settings. They stay on your computers and are never part of the download. */
ipcMain.handle('room:save', (_, r) => writeSafe(roomFile(), JSON.stringify(r)))
let offer = null
ipcMain.on('sync:offer', (_, o) => { const first = !offer; offer = o; if (first && o) sync.look() })
// Windows blocks incoming connections by default, so the Mac answers and the PC does the calling.
const sync = new Sync({ port: +process.env.HOMECINEMA_SYNC || 47850, serve: process.env.HOMECINEMA_ROLE ? process.env.HOMECINEMA_ROLE === 'serve' : mac, active: () => link.ready, offer: () => offer, receive: m => tell('peer', m) })
ipcMain.handle('link:start', (_, h) => { if (!goodHost(h)) return false; host = h; link.start(h); return true })
ipcMain.on('link:send', (_, line, key) => { if (typeof line === 'string' && /^[A-Z0-9 .:/?+-]{2,60}$/.test(line)) link.send(line, key) })
ipcMain.handle('web:get', (_, area, type, extra) => web.get(link.address || host, area, type, extra))
ipcMain.handle('web:set', (_, area, type, xml) => web.set(link.address || host, area, type, xml))
ipcMain.handle('open:receiver', () => shell.openExternal(`http://${link.address || host}:11080`))
ipcMain.handle('open:micsettings', () => shell.openExternal(mac ? 'x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone' : 'ms-settings:privacy-microphone'))
ipcMain.handle('mic', async () => mac ? systemPreferences.askForMediaAccess('microphone') : true)
const safeName = s => String(s).replace(/[\\/:*?"<>|]/g, '-').slice(0, 80)
ipcMain.handle('file:export', async (_, p) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: safeName(p.name) + '.homecinema', filters: [{ name: 'Home Cinema preset', extensions: ['homecinema'] }] })
  if (r.canceled) return false
  writeSafe(r.filePath, JSON.stringify(p)); return true
})
ipcMain.handle('file:import', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Home Cinema preset', extensions: ['homecinema', 'json'] }] })
  return r.canceled ? null : { data: readJSON(r.filePaths[0]) }
})
ipcMain.handle('file:audyssey', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Choose an Audyssey file', defaultPath: app.getPath('downloads'), properties: ['openFile'], filters: [{ name: 'Audyssey file', extensions: ['ady'] }] })
  if (r.canceled) return null
  const f = r.filePaths[0]; let data = null
  try { if (fs.statSync(f).size < 128 * 1024 * 1024) data = readAudyssey(fs.readFileSync(f, 'utf8')) } catch {}
  return { file: path.basename(f, path.extname(f)), data }
})
ipcMain.handle('file:backup', async () => {
  const r = await dialog.showSaveDialog(win, { defaultPath: `Marantz backup ${new Date().toISOString().slice(0, 10)}.avr` })
  if (r.canceled) return false
  tell('busy', 'Backing up the receiver…')
  try { writeSafe(r.filePath, await fullBackup(link.address || host)); return true } finally { tell('busy', null) }
})

link.onLine = l => tell('line', l)
link.onState = up => { tell('state', up); if (up) sync.look() }
link.discover = discover

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'media'))
  menu(); createWindow(); updates(); sync.start()
  app.on('activate', () => { if (!win) createWindow() })
})
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus() } })
app.on('window-all-closed', () => app.quit())
