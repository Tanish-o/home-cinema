// Runs every test file side by side, each with its own pretend receiver address, then prints the results one file at a time.
// Only Windows can give each file its own address, so a Mac runs them one after another.
const { spawn } = require('child_process'), path = require('path')
const files = ['controls.js', 'sharing.js', 'layout.js', 'clarity.js', 'audyssey.js', 'equaliser.js', 'seating.js', 'presets.js', 'seats.mjs', 'merge.mjs'].filter(f => require('fs').existsSync(path.join(__dirname, f)))
const one = (f, i) => new Promise(done => {
  const t = Date.now(), env = process.platform === 'win32' ? { ...process.env, PRETEND_HOST: '127.0.0.' + (i + 2) } : process.env
  const c = spawn(process.execPath, [path.join(__dirname, f)], { env, stdio: ['ignore', 'pipe', 'pipe'] }); let text = ''
  for (const s of [c.stdout, c.stderr]) s.setEncoding('utf8').on('data', d => { text += d })
  c.on('close', code => { console.log(`\n== ${f} (${Math.round((Date.now() - t) / 1000)} s): ${code ? 'FAILED' : 'passed'}\n${text.trim()}`); done(code) })
})
;(async () => {
  let codes = []
  if (process.platform === 'win32') {
    // Longest first, three at a time: more windows than that slow the 3D room down enough to upset the timing.
    const left = files.map((f, i) => [f, i]); await Promise.all([1, 2, 3].map(async () => { for (let x; (x = left.shift());) codes.push(await one(...x)) }))
  } else for (const f of files) codes.push(await one(f))
  process.exit(codes.some(Boolean) ? 1 : 0)
})()
