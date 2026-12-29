const { _electron } = require('playwright-core'), { spawn } = require('child_process'), fs = require('fs'), path = require('path')
const root = path.join(__dirname, '..'), out = path.join(__dirname, 'output')
exports.out = out
/** Each test file can use its own address on this computer, so they can run side by side. Never anything but this computer. */
const host = /^127\.0\.0\.\d+$/.test(process.env.PRETEND_HOST || '') ? process.env.PRETEND_HOST : '127.0.0.1'
/** Starts the pretend receiver. `sent()` lists everything the app has told it. */
exports.receiver = async () => {
  const log = [], go = () => new Promise((ok, no) => {
    const c = spawn(process.execPath, [path.join(__dirname, 'receiver.js')], { stdio: ['ignore', 'pipe', 'inherit'] })
    c.once('exit', n => no(new Error(`The pretend receiver stopped (${n}). Is something else using port 23 or 11080?`)))
    c.stdout.setEncoding('utf8').on('data', d => { for (const l of d.split('\n')) if (l === '-- ready') ok(c); else if (l) log.push(l) })
  })
  const r = { sent: () => log, child: await go(), stop: () => r.child.kill(), start: async () => { r.child = await go() } }
  process.on('exit', () => r.child.kill()); return r
}
/** Opens the app on a throwaway data folder. It can only ever reach the pretend receiver. */
exports.open = async ({ dir = 'data', empty, extra } = {}) => {
  const data = path.join(out, dir), bin = process.env.APP_UNDER_TEST, sample = require('./sample')
  fs.rmSync(data, { recursive: true, force: true }); fs.mkdirSync(data, { recursive: true })
  if (!empty) { fs.writeFileSync(path.join(data, 'presets.json'), JSON.stringify(sample.presets)); fs.writeFileSync(path.join(data, 'room.json'), JSON.stringify(sample.room)) }
  const a = await _electron.launch({ executablePath: bin || require('electron'), args: [...(process.env.CI ? [] : ['--disable-features=CalculateNativeWinOcclusion']), ...(bin ? [] : [root])], env: { ...process.env, HOMECINEMA_DATA: data, HOMECINEMA_HOST: host, HOMECINEMA_SYNC: '48950', ...extra } })
  const p = await a.firstWindow(), errs = []
  // Keep test windows off the screen, so nobody using the computer closes one by accident. Nobody is there on GitHub.
  if (!process.env.CI) await a.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setSkipTaskbar(true); w.setPosition(-6000, 0) })
  let closing = false; const close = a.close.bind(a); a.close = () => { closing = true; return close() }
  a.process().once('exit', (code, signal) => { if (!closing) console.log(`NOTE the ${dir} window closed early at ${new Date().toLocaleTimeString()} (code ${code}, signal ${signal}). Code 0 usually means someone closed it.`) })
  p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver|swiftshader/i.test(m.text())) errs.push(m.text().slice(0, 300)) }); p.on('pageerror', e => errs.push('PAGE ' + e.message))
  // GitHub's computers have no graphics card, so starting can take much longer there. If it never connects, say what the window showed.
  const began = Date.now(); await p.waitForSelector('.who i.ok', { timeout: process.env.CI ? 90000 : 30000 }).catch(async e => {
    const seen = await Promise.race([p.evaluate(() => document.visibilityState + ', shows: ' + (document.body.innerText.replace(/\s+/g, ' ').slice(0, 200) || 'nothing')), new Promise(r => setTimeout(r, 5000, 'the window does not answer'))]).catch(x => x.message)
    throw new Error(`the ${dir} window did not connect in ${Math.round((Date.now() - began) / 1000)} s (${seen}). Errors: ${errs.join(' / ').slice(0, 300) || 'none'}. ${e.message.split('\n')[0]}`)
  }); await p.waitForTimeout(1500)
  return { a, p, errs, data, shot: n => p.screenshot({ path: path.join(out, n + '.png') }) }
}
/** Counts checks and sets the result of the whole script. */
exports.checks = () => { const c = { bad: 0, ok(n, good, x = '') { if (!good) c.bad++; console.log(good ? 'ok  ' : 'FAIL', n, good ? '' : x) }, end(errs) { c.ok('no errors in the app', !errs.length, errs); console.log(c.bad ? `${c.bad} FAILED` : 'ALL PASSED'); process.exitCode = c.bad ? 1 : 0 } }; return c }
exports.run = f => f().then(() => process.exit(), e => { console.log('FAIL crashed:', e.message.slice(0, 700)); process.exit(1) })
