// After a release: an installed older copy must find the new version, download it, and install it on closing.
const { _electron } = require('playwright-core'), { execFileSync } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os')
const exe = process.env.APP_UNDER_TEST, want = process.argv[2], mac = process.platform === 'darwin', data = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-')), bundle = path.resolve(exe, '../../..')
const pending = mac ? path.join(data, 'update', want) : path.join(process.env.LOCALAPPDATA, 'home-cinema-updater', 'pending')
const version = () => { try { return (mac ? execFileSync('defaults', ['read', bundle + '/Contents/Info', 'CFBundleShortVersionString']) : execFileSync('powershell', ['-NoProfile', '-Command', `(Get-Item '${exe}').VersionInfo.ProductVersion`])).toString().trim() } catch { return '' } }
const downloaded = () => mac ? fs.existsSync(pending + '/Home Cinema.app') && !fs.existsSync(pending + '/update.zip') : fs.existsSync(path.join(pending, 'update-info.json')) && fs.readdirSync(pending).some(f => f.includes(want) && !f.startsWith('temp'))
const until = async (f, s) => { for (let i = 0; i < s; i++) { if (f()) return true; await new Promise(r => setTimeout(r, 1000)) } return false }
;(async () => {
  console.log('installed:', version(), 'wanted:', want)
  const a = await _electron.launch({ executablePath: exe, env: { ...process.env, HOMECINEMA_HOST: '127.0.0.1', HOMECINEMA_DATA: data, HOMECINEMA_SYNC: '48990' } }); await a.firstWindow()
  const got = await until(downloaded, 180)
  console.log(got ? 'ok   update downloaded' : 'FAIL update not downloaded'); await new Promise(r => setTimeout(r, 5000)); await a.close()
  const done = got && await until(() => version().startsWith(want), 120); console.log(done ? 'ok   updated by itself to ' + version() : 'FAIL still ' + version()); process.exit(done ? 0 : 1)
})().catch(e => { console.log('FAIL', e.message); process.exit(1) })
