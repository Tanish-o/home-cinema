// Automatic updates on the Mac. The usual updater needs a paid Apple account, so this one does the same job by itself:
// download the published app, check it is complete, and swap it in when the app closes.
const { execFile, spawn } = require('child_process'), { promisify } = require('util'), { createHash } = require('crypto'), fs = require('fs'), path = require('path')
const run = promisify(execFile)
const newer = (a, b) => { const [x, y] = [a, b].map(v => v.split('.').map(Number)); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false }

/** Downloads the newest version if it is newer than `version`. Returns { version, app }, or null when there is nothing new. */
async function fetchUpdate({ base, version, dir }) {
  const get = async f => { const r = await fetch(`${base}/${f}`); if (!r.ok) throw new Error(`${f}: ${r.status}`); return Buffer.from(await r.arrayBuffer()) }
  const info = (await get('latest-mac.yml')).toString(), read = re => { const m = re.exec(info); if (!m) throw new Error('The update list is not readable'); return m[1] }
  const latest = read(/^version: '?(\d+\.\d+\.\d+)'?$/m); if (!newer(latest, version)) return null
  const zip = await get(read(/^path: ([\w.-]+\.zip)$/m))
  if (createHash('sha512').update(zip).digest('base64') !== read(/^sha512: (\S+)$/m)) throw new Error('The download is not complete')
  // Each version has its own folder, so a bad download never harms one that is already waiting.
  const into = path.join(dir, latest), file = path.join(into, 'update.zip'), app = path.join(into, 'Home Cinema.app')
  fs.rmSync(into, { recursive: true, force: true }); fs.mkdirSync(into, { recursive: true })
  fs.writeFileSync(file, zip); await run('ditto', ['-xk', file, into]); fs.rmSync(file)
  await run('codesign', ['--verify', '--deep', '--strict', app])
  for (const f of fs.readdirSync(dir)) if (f !== latest) fs.rmSync(path.join(dir, f), { recursive: true, force: true })
  return { version: latest, app }
}

/** Waits for the running app to close, then puts the new one in its place. If that fails, the old one is put back. */
function swapAfterExit({ pid, app, target, reopen }) {
  const script = `while kill -0 "$1" 2>/dev/null; do sleep 0.2; done
rm -rf "$3.new" "$3.old"
ditto "$2" "$3.new" && mv "$3" "$3.old" && mv "$3.new" "$3"
[ -e "$3" ] || mv "$3.old" "$3"
rm -rf "$3.new" "$3.old" "$2"
[ "$4" = yes ] && open "$3"`
  spawn('/bin/sh', ['-c', script, 'sh', String(pid), app, target, reopen ? 'yes' : 'no'], { detached: true, stdio: 'ignore' }).unref()
}
module.exports = { fetchUpdate, swapAfterExit, newer }
