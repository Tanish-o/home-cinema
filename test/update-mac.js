// The Mac's own updater, with small stand-in apps and a pretend download page on this computer.
const { fetchUpdate, swapAfterExit, newer } = require('../update-mac'), { checks, run, out } = require('./lib'), { execFileSync, spawn } = require('child_process'), { createHash } = require('crypto'), fs = require('fs'), path = require('path'), http = require('http'), os = require('os')
run(async () => {
  const c = checks(), ok = c.ok, top = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-update-')), wait = ms => new Promise(r => setTimeout(r, ms))
  const make = (where, v) => { const a = path.join(top, where, 'Home Cinema.app'); fs.mkdirSync(a + '/Contents/MacOS', { recursive: true }); fs.copyFileSync('/usr/bin/true', a + '/Contents/MacOS/Home Cinema'); fs.writeFileSync(a + '/Contents/Info.plist', `<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleExecutable</key><string>Home Cinema</string><key>CFBundleIdentifier</key><string>test.homecinema</string><key>CFBundleShortVersionString</key><string>${v}</string></dict></plist>`); execFileSync('codesign', ['--force', '--sign', '-', a], { stdio: 'ignore' }); return a }
  const version = a => { try { return /String<\/key><string>([\d.]+)/.exec(fs.readFileSync(a + '/Contents/Info.plist', 'utf8'))[1] } catch { return 'missing' } }
  ok('compares versions as numbers', newer('2.10.0', '2.9.9') && !newer('2.6.1', '2.6.1') && !newer('2.6.0', '2.6.1'))
  execFileSync('ditto', ['-ck', '--keepParent', make('new', '2.0.0'), top + '/app.zip']); const zip = fs.readFileSync(top + '/app.zip'), files = { '/app.zip': zip }
  const list = (v, sum = createHash('sha512').update(zip).digest('base64')) => { files['/latest-mac.yml'] = `version: ${v}\nfiles:\n  - url: app.zip\n    sha512: ${sum}\npath: app.zip\nsha512: ${sum}\n` }
  const s = http.createServer((q, r) => { if (!files[q.url]) r.statusCode = 404; r.end(files[q.url]) }); await new Promise(r => s.listen(0, '127.0.0.1', r))
  const look = v => fetchUpdate({ base: `http://127.0.0.1:${s.address().port}`, version: v, dir: top + '/update' })
  list('2.0.0'); ok('nothing to do on the newest version', await look('2.0.0') === null)
  const u = await look('1.0.0'); ok('downloads a newer version', u?.version === '2.0.0' && version(u.app) === '2.0.0')
  list('3.0.0', 'bad'); ok('refuses a damaged download', await look('1.0.0').then(() => false, () => true) && version(u.app) === '2.0.0')
  // Swap: only after the running app has closed
  const target = make('installed', '1.0.0'), running = spawn('sleep', ['60']); swapAfterExit({ pid: running.pid, app: u.app, target, reopen: false })
  await wait(800); ok('waits while the app is open', version(target) === '1.0.0'); running.kill(); await wait(2500); ok('installs once it has closed', version(target) === '2.0.0'); ok('leaves nothing behind', fs.readdirSync(path.dirname(target)).length === 1)
  swapAfterExit({ pid: running.pid, app: top + '/gone.app', target, reopen: false }); await wait(1500); ok('a failed install keeps the old app', version(target) === '2.0.0')
  s.close(); fs.rmSync(top, { recursive: true, force: true }); c.end([])
})
