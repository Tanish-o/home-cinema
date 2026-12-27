// The Seats screen: what reaches the pretend receiver, and that the seat change stays separate from the sound itself.
const { open, receiver, checks, run } = require('./lib'), fs = require('fs')
run(async () => {
  const c = checks(), ok = c.ok, r = await receiver(), sent = r.sent, { a, p, errs, data, shot } = await open({ dir: 'seating' })
  const wait = ms => p.waitForTimeout(ms), since = async (f, ms = 2200) => { const n = sent().length; await f(); await wait(ms); return sent().slice(n) }, tab = t => p.click(`nav >> text=${t}`).then(() => wait(300))
  const now = {}, level = k => { for (const l of sent()) { const m = /^SSLEV(\w+) (\d+)$/.exec(l); if (m) now[m[1]] = m[2].length === 3 ? m[2] / 10 : +m[2] } return now[k] }, seat = n => p.click(`[aria-label="Seat ${n}"]`), step = async (l, k) => { await p.focus(`.track[aria-label="${l}"]`); await p.keyboard.press(k) }
  const toast = () => p.locator('.toast').textContent({ timeout: 1500 }).catch(() => ''), card = n => p.locator('.preset', { has: p.locator(`h2:text-is("${n}")`) }), saved = n => JSON.parse(fs.readFileSync(data + '/presets.json')).find(x => x.name === n)
  let l
  await tab('Seats'); await shot('seats-off')
  l = await since(() => seat(1)); ok('seat 1: left softer, right louder', level('SL') < 53 && level('SR') > 53.5 && level('TML') < 51 && level('TMR') > 51, l); ok('timing follows', l.some(x => /^SSSDESL 0[12]/.test(x)) && l.some(x => /^SSSDESR 0[34]/.test(x)), l)
  ok('voices, subwoofer and volume are left alone', !l.some(x => /^(SSLEVC|SSLEVSW|SSSDEC|SSSDESW|MV)/.test(x)), l); ok('the chosen seat reads as balanced', (await p.locator('[aria-label="Seat 1"]').innerText()).includes('Balanced')); await shot('seats-one')
  l = await since(() => p.click('footer >> text=Undo')); ok('undo puts everything back', level('SL') === 53 && level('SR') === 53.5 && l.includes('SSSDESL 0300'), l); ok('and unselects the seat', await p.locator('[aria-label="Seat 1"]').getAttribute('aria-pressed') === 'false')
  await since(() => p.click('text=Everyone')); ok('everyone: all four chosen, sides stay equal', await p.locator('.seatrow .on').count() === 4 && 53 - level('SL') === 53.5 - level('SR'), now); ok('says honestly what it cannot do', (await p.locator('.page').innerText()).includes('no setting can change that')); await shot('seats-all')
  const before = level('TML'); await since(() => step('Atmos height effects', 'ArrowRight')); ok('height effects raise the overheads', level('TML') === before + 0.5 && level('FHL') > 54 - 1, now)
  await since(async () => { await seat(2); await seat(3); await seat(4) }); await since(() => p.click('text=Turn off seat changes')); ok('turning off brings back the original sound', level('SL') === 53 && level('SR') === 53.5 && level('TML') === 51 && level('FHL') === 54 && level('FL') === 52, now)
  // The seat change sits on top of whichever preset plays, and is never saved into one
  await since(() => seat(4)); const lift = level('SL') - 53; ok('seat 4 lifts the far left', lift > 0, lift)
  await tab('All controls'); await since(async () => { await p.focus('.fader[aria-label="Centre"]'); await p.keyboard.press('ArrowUp'); await p.focus('.fader[aria-label="Subwoofer"]'); await p.keyboard.press('ArrowUp') })
  await tab('Presets'); await since(async () => { await p.click('text=Save the current sound'); await p.fill('[aria-label="Preset name"]', 'Seat test'); await p.click('dialog >> text=Save >> nth=-1') }, 700)
  const v = saved('Seat test').tuning.values; ok('presets are saved without the seat change', v.SSLEVSL === '53' && v.SSLEVSR === '535' && v.SSSDESL === '0300' && v.SSLEVC === '515', v); ok('and still show as Playing', await card('Seat test').getByText('Playing').count() === 1)
  l = await since(() => card('raja 1').getByText('Use this').click(), 3000); ok('another preset gets the seat change on top', level('SL') === 47 + lift && level('C') === 46, [level('SL'), lift]); ok('and shows as Playing', await card('raja 1').getByText('Playing').count() === 1)
  l = await since(() => p.click('footer >> text=Undo'), 3000); ok('undo returns to the sound before, seat included', level('SL') === 53 + lift && await card('Seat test').getByText('Playing').count() === 1, now)
  // A change by hand becomes part of the sound, not of the seat
  await tab('All controls'); if (await p.locator('.switch[aria-checked=true] >> text=Move left and right together').count()) await p.click('text=Move left and right together'); await since(async () => { await p.focus('.fader[aria-label="Surround Left"]'); await p.keyboard.press('ArrowUp') })
  await tab('Seats'); await since(() => p.click('text=Turn off seat changes')); ok('a fader moved by hand is kept', level('SL') === 53.5, now)
  // Each speaker preset remembers its own seats, and Preset 2 stays locked
  await since(() => seat(2)); await p.click('.right >> [role=radio] >> nth=1'); await p.waitForSelector('.banner', { timeout: 6000 }); await wait(1800); ok('Preset 2 has its own seats', await p.locator('.seatrow .on').count() === 0)
  l = await since(() => seat(1)); ok('Preset 2 refuses seat changes', !l.length && (await toast()).includes('protected'), l); await p.click('.right >> [role=radio] >> nth=0'); await wait(2600); ok('Preset 1 remembers seat 2', await p.locator('[aria-label="Seat 2"]').getAttribute('aria-pressed') === 'true')
  await a.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1080, 700)); await wait(700); await shot('seats-small'); ok('six tabs fit in the smallest window', await p.evaluate(() => { const n = document.querySelector('nav').getBoundingClientRect(), w = document.querySelector('.who').getBoundingClientRect(), q = document.querySelector('.right .choice').getBoundingClientRect(); return n.left >= w.left + 150 && n.right <= q.left + 1 && document.documentElement.scrollWidth <= innerWidth }))
  await a.close(); c.end(errs)
})
