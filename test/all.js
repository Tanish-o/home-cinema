// On GitHub, what failed is also shown on the page of the run, where nobody needs to sign in to read it.
// Runs every test file side by side, each with its own pretend receiver address, then prints the results one file at a time.
// Only Windows can give each file its own address, so a Mac runs them one after another. So does GitHub, whose computers are too slow for three at once.
const { spawn, spawnSync } = require('child_process'), path = require('path'), win = process.platform === 'win32', together = win && !process.env.CI, LIMIT = 6 * 60000
const files = ['controls.js', 'sharing.js', 'layout.js', 'clarity.js', 'audyssey.js', 'equaliser.js', 'seating.js', 'presets.js', 'edits.js', 'together.js', 'seats.mjs', 'merge.mjs'].filter(f => require('fs').existsSync(path.join(__dirname, f)))
const one = (f, i) => new Promise(done => {
  const t = Date.now(), env = together ? { ...process.env, PRETEND_HOST: '127.0.0.' + (i + 2) } : process.env
  const c = spawn(process.execPath, [path.join(__dirname, f)], { env, stdio: ['ignore', 'pipe', 'pipe'] }); let text = ''
  for (const s of [c.stdout, c.stderr]) s.setEncoding('utf8').on('data', d => { text += d })
  // A stuck file is stopped, with everything it opened, so it can never hold up the rest. "exit" rather than "close": a window left behind can keep the output open.
  const stuck = setTimeout(() => { text += `\nFAIL took longer than ${LIMIT / 60000} minutes and was stopped`; if (win) spawnSync('taskkill', ['/pid', String(c.pid), '/T', '/F']); else c.kill('SIGKILL') }, LIMIT)
  c.on('exit', async n => { clearTimeout(stuck); await new Promise(r => setTimeout(r, 300)); const code = n ?? 1; console.log(`\n== ${f} (${Math.round((Date.now() - t) / 1000)} s): ${code ? 'FAILED' : 'passed'}\n${text.trim()}`); if (code && process.env.GITHUB_ACTIONS) console.log(`::error title=${f}::${(text.split('\n').filter(l => l.startsWith('FAIL') || l.startsWith('NOTE')).join('\n') || text.trim().slice(-600)).slice(0, 1500).replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A')}`); done(code) })
})
;(async () => {
  let codes = []
  if (together) {
    // Longest first, three at a time: more windows than that slow the 3D room down enough to upset the timing.
    const left = files.map((f, i) => [f, i]); await Promise.all([1, 2, 3].map(async () => { for (let x; (x = left.shift());) codes.push(await one(...x)) }))
  } else for (const f of files) codes.push(await one(f))
  process.exit(codes.some(Boolean) ? 1 : 0)
})()
