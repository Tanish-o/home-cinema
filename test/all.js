// Runs every test file side by side, each with its own pretend receiver address, then prints the results one file at a time.
// Only Windows can give each file its own address, so a Mac runs them one after another.
const { spawn, spawnSync } = require('child_process'), path = require('path'), win = process.platform === 'win32', LIMIT = 5 * 60 * 1000
const files = ['controls.js', 'sharing.js', 'layout.js', 'clarity.js', 'audyssey.js', 'equaliser.js', 'seating.js', 'presets.js', 'seats.mjs', 'merge.mjs', ...(win ? [] : ['update-mac.js'])]
const one = (f, i) => new Promise(done => {
  const t = Date.now(), env = win ? { ...process.env, PRETEND_HOST: '127.0.0.' + (i + 2) } : process.env
  const c = spawn(process.execPath, [path.join(__dirname, f)], { env, stdio: ['ignore', 'pipe', 'pipe'], detached: !win }); let text = ''
  for (const s of [c.stdout, c.stderr]) s.setEncoding('utf8').on('data', d => { text += d })
  // A stuck test is stopped, with every window it opened, so it can never hold up an update for long.
  const clean = () => { if (win) spawnSync('taskkill', ['/PID', c.pid, '/T', '/F']); else try { process.kill(-c.pid, 'SIGKILL') } catch {} }
  const stuck = setTimeout(() => { text += '\nSTUCK: stopped after 5 minutes'; clean() }, LIMIT)
  c.on('exit', code => { clearTimeout(stuck); if (!win) clean(); setTimeout(() => { console.log(`\n== ${f} (${Math.round((Date.now() - t) / 1000)} s): ${code === 0 ? 'passed' : 'FAILED'}\n${text.trim()}`); done(code === 0 ? null : [f, i]) }, 300) })
})
;(async () => {
  // Longest first, three at a time on Windows: more windows than that slow the 3D room down enough to upset the timing.
  const left = files.map((f, i) => [f, i]), again = []
  await Promise.all(Array(win ? 3 : 1).fill().map(async () => { for (let x; (x = left.shift());) { const bad = await one(...x); if (bad) again.push(bad) } }))
  // A busy computer can upset the timing, so a failed file gets one more try by itself. Failing twice counts.
  let failed = 0; for (const x of again) { console.log(`\nTrying ${x[0]} once more`); if (await one(...x)) failed++ }
  process.exit(failed ? 1 : 0)
})()
