// Two copies of the app side by side, sharing presets the way two computers at home would.
const { open, receiver, checks, run } = require('./lib'), sample = require('./sample'), fs = require('fs')
// Its own port each time, so it never meets another copy of this test on this computer or elsewhere at home.
const port = String(49000 + 2 * (process.pid % 3000))
run(async () => {
  const c = checks(), ok = c.ok; await receiver()
  const B = await open({ dir: 'them', empty: true, extra: { HOMECINEMA_ROLE: 'client', HOMECINEMA_SYNC: port } }); await B.p.click('nav >> text=Presets'); await B.p.waitForTimeout(800); const first = await B.p.locator('.preset h2').allTextContents(); ok('a new install has the original presets', JSON.stringify(first) === JSON.stringify(['raja 1', 'Main', 'My sound, 24 Dec', '2.1 Music', '90s Film Songs', 'Before I started', 'Audyssey file']), first); ok('exactly as saved', JSON.stringify(JSON.parse(fs.readFileSync(B.data + '/presets.json')).map(p => p.tuning)) === JSON.stringify(sample.presets.map(p => p.tuning))); await B.shot('them-first')
  const M = await open({ dir: 'me', extra: { HOMECINEMA_ROLE: 'serve', HOMECINEMA_SYNC: port } }); await M.p.click('nav >> text=Presets')
  const names = x => x.p.locator('.preset h2').allTextContents(), until = async (x, f) => { for (let i = 0; i < 60; i++) { if (f(await names(x))) return true; await x.p.waitForTimeout(500) } return false }
  const setName = async (x, n) => { await x.p.click('[aria-label=Settings]'); const i = x.p.locator('dialog label input'); await i.fill(n); if (x === M) { await x.p.waitForTimeout(7000); ok('a name being typed is not lost when the screen refreshes', await i.inputValue() === n, await i.inputValue()) } await i.press('Tab'); await x.p.click('dialog >> text=Done') }; await setName(M, 'Me'); await setName(B, 'Sam')
    for (let i = 0; i < 60 && !fs.existsSync(B.data + '/room.json'); i++) await B.p.waitForTimeout(500); ok('still just the originals after meeting', (await names(B)).length === 7, await names(B)); ok('the other computer gets the room measurements', Object.keys(JSON.parse(fs.readFileSync(B.data + '/room.json')).room.speakers).length > 8)
  const save = async (x, n) => { await x.p.click('text=Save the current sound'); await x.p.fill('[aria-label="Preset name"]', n); await x.p.click('dialog >> text=Save >> nth=-1') }
  await save(B, 'Their movie'); await save(M, 'My movie')
  const card = (x, n) => x.p.locator('.preset', { has: x.p.locator(`h2:text-is("${n}")`) }), menu = async (x, n, t) => { await card(x, n).getByLabel('More for').click(); await x.p.click('text=' + t) }
  await menu(B, 'raja 1', 'Replace with the current sound…'); await B.p.click('dialog >> text="Replace"'); await menu(B, 'Main', 'Delete…'); await B.p.click('dialog >> text="Delete"')
  const [a, b] = await Promise.all([until(M, n => n.includes('Their movie') && n.includes('raja 1 (Sam)')), until(B, n => n.includes('My movie'))])
  ok('their new preset and their edit reach me separately', a, [await names(M), M.errs, await M.p.evaluate(() => document.body.innerText.slice(0, 300)).catch(e => e.message)]); ok('my new preset reaches them', b, await names(B)); ok('says who it came from', (await card(M, 'Their movie').innerText()).includes('From Sam')); await M.shot('me-after')
  await M.p.waitForTimeout(4000); const m = await names(M), d = await names(B); ok('my Main and raja 1 untouched', m.includes('Main') && m.includes('raja 1') && JSON.stringify(JSON.parse(fs.readFileSync(M.data + '/presets.json')).find(p => p.name === 'raja 1').tuning) === JSON.stringify(sample.presets[0].tuning)); ok('what they deleted stays deleted for them', !d.includes('Main'), d); ok('no duplicates', new Set(m).size === m.length && new Set(d).size === d.length, [m, d])
  const st = async h => (await fetch(`http://127.0.0.1:${+port + 1}/sync`, { method: 'POST', headers: h, body: '{}' }).catch(e => ({ status: e.message }))).status; ok('web pages can’t read it', await st({}) === 403 && await st({ 'x-home-cinema': '1', origin: 'http://x' }) === 403)
  await B.p.click('nav >> text=Theatre'); await B.p.waitForTimeout(1800); await B.shot('them-room'); await B.p.click('[aria-label=Settings]'); await B.p.waitForTimeout(400); await B.shot('them-settings')
  await M.a.close(); await B.a.close(); c.end([...M.errs, ...B.errs])
})
