// Adjusting a preset while it plays, saving that into it, and Reset to default.
const { open, receiver, checks, run } = require('./lib'), fs = require('fs')
run(async () => {
  const c = checks(), ok = c.ok, r = await receiver(), sent = r.sent, { a, p, errs, data, shot } = await open({ dir: 'edits' })
  const wait = ms => p.waitForTimeout(ms), since = async (f, ms = 2200) => { const n = sent().length; await f(); await wait(ms); return sent().slice(n) }, tab = t => p.click(`nav >> text=${t}`).then(() => wait(300))
  const card = n => p.locator('.preset', { has: p.locator(`h2:text-is("${n}")`) }), use = n => card(n).getByText('Use this').click(), press = (sel, k = 'ArrowRight') => p.focus(sel).then(() => p.keyboard.press(k)), treble = '.track[aria-label="Treble"]', sub = '.fader[aria-label="Subwoofer"]'
  const prefs = () => JSON.parse(fs.readFileSync(data + '/settings.json')), disk = n => JSON.parse(fs.readFileSync(data + '/presets.json')).find(x => x.name === n), strip = () => p.locator('.nowplaying'), songs = () => prefs().edits['builtin-songs90']
  const reset = async n => { await card(n).getByLabel('More for').click(); await p.click('.menu >> text=Reset to default…'); await p.click('dialog >> text="Reset"') }
  let l
  await tab('Presets'); await since(() => use('90s Film Songs')); await p.hover('.preset.on .pill.strong'); await wait(300); ok('Playing stays lit under the mouse', (await p.locator('.preset.on .pill.strong').evaluate(e => getComputedStyle(e).backgroundImage)).includes('gradient'))
  await tab('All controls'); ok('says what is playing', (await strip().innerText()).includes('90s Film Songs') && await strip().getByText('Save changes').isDisabled()); 
  // Measured from the strip, because a small window scrolls to the slider being used.
  const below = async () => (await p.locator(sub).boundingBox()).y - (await strip().boundingBox()).y, top = await below()
  await since(async () => { await press(treble); await press(sub, 'ArrowUp') }); ok('notices adjustments', (await strip().innerText()).includes('not saved yet')); ok('nothing jumps', Math.abs(await below() - top) < 2, [top, await below()]); await shot('edits-strip')
  // A built-in preset
  await strip().getByText('Save changes').click(); await wait(700); ok('saves into a built-in preset', songs()?.values.PSTRE === '53' && songs().values.SSLEVSW === '485' && songs().mode === 'AUTO', songs()); ok('only what it held or what was moved', Object.keys(songs().values).length === 10, songs())
  ok('then plays as saved', (await strip().innerText()).includes('Playing as saved')); await tab('Presets'); ok('the card says so', (await card('90s Film Songs').innerText()).includes('Changed by you') && await p.locator('.preset.on').count() === 1); await shot('edits-card')
  l = await since(() => use('Audyssey file')); ok('another preset gets its own sound, without the song tone', l.includes('PSTONE CTRL OFF') && l.includes('PSTRE 50') && l.includes('PSBAS 50'), l)
  l = await since(() => use('90s Film Songs')); ok('the saved change is used next time', l.includes('PSTRE 53') && l.includes('SSLEVSW 485'), l)
  l = await since(() => use('2.1 Music')); ok('the added subwoofer change does not follow', l.includes('SSLEVSW 475'), l); await since(() => use('90s Film Songs'))
  l = await since(() => reset('90s Film Songs')); ok('reset brings back the default and plays it', l.includes('PSTRE 52') && l.includes('SSLEVSW 475') && !songs() && !(await card('90s Film Songs').innerText()).includes('Changed by you'), l)
  // Dropping changes
  await tab('All controls'); await since(async () => { await press(treble); await press(sub, 'ArrowUp') }); l = await since(() => strip().getByText('Back to saved').click()); ok('back to saved drops everything adjusted', l.includes('PSTRE 52') && l.includes('SSLEVSW 475'), l)
  // One of the person's own
  await tab('Presets'); await since(() => use('raja 1')); const was = JSON.stringify(disk('raja 1').tuning), id = disk('raja 1').id; await tab('Live'); ok('also on the Live tab', await strip().count() === 1); await tab('All controls'); await since(() => press(sub, 'ArrowUp')); await strip().getByText('Save changes').click(); await wait(700)
  ok('saves into your own preset', disk('raja 1').tuning.values.SSLEVSW === '455' && disk('raja 1').id === id, disk('raja 1').tuning.values); ok('without taking on a listening style', !disk('raja 1').tuning.mode); await tab('Presets'); l = await since(() => reset('raja 1')); ok('reset works for your own too', JSON.stringify(disk('raja 1').tuning) === was && l.includes('SSLEVSW 45'), [l, disk('raja 1').tuning.values])
  await card('raja 1').getByLabel('More for').click(); ok('no reset when there is nothing to reset', await p.locator('.menu >> text=Reset').count() === 0); await p.keyboard.press('Escape')
  // Kept after closing the app
  await since(() => use('90s Film Songs')); await tab('All controls'); await since(() => press(treble)); await strip().getByText('Save changes').click(); await wait(900); ok('ready to be read back on the next start', songs().values.PSTRE === '53'); await p.reload(); await p.waitForSelector('nav'); await wait(4000); await tab('Presets')
  ok('still changed and highlighted after a restart', (await card('90s Film Songs').innerText()).includes('Changed by you') && await card('90s Film Songs').evaluate(e => e.classList.contains('on')) && await card('90s Film Songs').getByText('Save changes').count() === 0)
  await a.close(); c.end(errs)
})
