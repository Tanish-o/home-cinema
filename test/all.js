// Runs every test file side by side, each with its own pretend receiver address, then prints the results one file at a time.
// Only Windows can give each file its own address, so a Mac runs them one after another. So does GitHub, whose computers are too slow for three at once.
// On GitHub, what failed is also shown on the page of the run, where nobody needs to sign in to read it.
const { spawn, spawnSync } = require('child_process'), path = require('path'), win = process.platform === 'win32', together = win && !process.env.CI, LIMIT = 6 * 60000
const files = ['controls.js', 'sharing.js', 'layout.js', 'clarity.js', 'audyssey.js', 'equaliser.js', 'seating.js', 'presets.js', 'edits.js', 'together.js', 'seats.mjs', 'merge.mjs', ...(win ? [] : ['update-mac.js'])]
/** Shows on GitHub what went wrong: a warning when the file gets another try, an error when it failed for good. */
const show = (kind, f, text) => { if (process.env.GITHUB_ACTIONS) console.log(`::${kind} title=${f}::${(text.split('\n').filter(l => /^(FAIL|NOTE)/.test(l)).join('\n') || text.trim().slice(-600) || 'It stopped without saying why.').slice(0, 1500).replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A')}`) }
const one = (f, i, last) => new Promise(done => {
  const t = Date.now(), env = together ? { ...process.env, PRETEND_HOST: '127.0.0.' + (i + 2) } : process.env
  const c = spawn(process.execPath, [path.join(__dirname, f)], { env, stdio: ['ignore', 'pipe', 'pipe'], detached: !win }); let text = ''
  for (const s of [c.stdout, c.stderr]) s.setEncoding('utf8').on('data', d => { text += d })
  // A stuck test is stopped, with every window it opened, so it can never hold up an update for long. "exit" rather than "close": a window left behind can keep the output open.
  const clean = () => { if (win) spawnSync('taskkill', ['/PID', String(c.pid), '/T', '/F']); else try { process.kill(-c.pid, 'SIGKILL') } catch {} }
  const stuck = setTimeout(() => { text += `\nFAIL took longer than ${LIMIT / 60000} minutes and was stopped`; clean() }, LIMIT)
  c.on('exit', code => { clearTimeout(stuck); if (!win) clean(); setTimeout(() => { console.log(`\n== ${f} (${Math.round((Date.now() - t) / 1000)} s): ${code === 0 ? 'passed' : 'FAILED'}\n${text.trim()}`); if (code !== 0) show(last ? 'error' : 'warning', f, text); done(code === 0 ? null : [f, i]) }, 300) })
})
;(async () => {
  // Longest first, three at a time: more windows than that slow the 3D room down enough to upset the timing.
  const left = files.map((f, i) => [f, i]), again = []
  await Promise.all(Array(together ? 3 : 1).fill().map(async () => { for (let x; (x = left.shift());) { const bad = await one(...x); if (bad) again.push(bad) } }))
  // A busy computer can upset the timing, so a failed file gets one more try by itself. Failing twice counts.
  let failed = 0; for (const x of again) { console.log(`\nTrying ${x[0]} once more`); if (await one(...x, true)) failed++ }
  process.exit(failed ? 1 : 0)
})()
