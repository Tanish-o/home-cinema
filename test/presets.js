// The built-in 2.1 preset, and saving under a name that is already used.
const { open, receiver, checks, run } = require('./lib'), fs = require('fs')
run(async () => {
  const c = checks(), ok = c.ok, r = await receiver(), sent = r.sent, { a, p, errs, data, shot } = await open({ dir: 'presets' })
  const wait = ms => p.waitForTimeout(ms), since = async (f, ms = 2500) => { const n = sent().length; await f(); await wait(ms); return sent().slice(n) }, tab = t => p.click(`nav >> text=${t}`).then(() => wait(300))
  const card = n => p.locator('.preset', { has: p.locator(`h2:text-is("${n}")`) }), use = n => card(n).getByText('Use this').click(), playing = async n => await card(n).getByText('Playing').count() === 1, mode = l => l.filter(x => x.startsWith('MS')).join()
  const disk = () => JSON.parse(fs.readFileSync(data + '/presets.json')), undo = () => p.click('footer >> text=Undo')
  let l
  await tab('Presets'); l = await since(() => use('2.1 Music')); ok('2.1 switches to Stereo', mode(l) === 'MSSTEREO', l); ok('it leaves volume, input, levels and distances alone', !l.some(x => /^(MV|SI|SSLEV|SSSDE)/.test(x)), l); ok('and shows as Playing', await playing('2.1 Music')); await shot('two-point-one')
  await card('2.1 Music').getByLabel('More for').click(); ok("it can't be deleted or replaced", await p.locator('.menu >> text=Delete…').count() === 0 && await p.locator('.menu >> text=Replace').count() === 0); await p.keyboard.press('Escape')
  l = await since(undo); ok('undo brings surround back', mode(l) === 'MSDOLBY DIGITAL', l)
  await since(() => use('2.1 Music')); l = await since(() => use('raja 1')); ok('the next film preset brings surround back', mode(l) === 'MSDOLBY DIGITAL', l); ok('and shows as Playing', await playing('raja 1'))
  l = await since(() => use('Main')); ok('ordinary presets leave the listening style alone', mode(l) === '', l)
  l = await since(() => card('2.1 Music').getByText('Compare').click()); ok('compare switches to Stereo', mode(l) === 'MSSTEREO', l); l = await since(() => p.locator('.preset >> text=Back to mine').first().click()); ok('and back again', mode(l) === 'MSDOLBY DIGITAL', l)
  // Stereo chosen by hand: the 2.1 preset fits too, but the chosen one is the one that plays
  await tab('All controls'); await p.click('.modes b:text-is("Stereo")'); await wait(1500); await tab('Presets'); await since(() => use('raja 1')); ok('the chosen preset shows as Playing, even in Stereo', await playing('raja 1') && !await playing('2.1 Music')); await since(() => use('2.1 Music')); ok('and so does 2.1 when it is chosen', await playing('2.1 Music') && !await playing('raja 1')); await since(() => use('Main'))
  // A stereo sound saved by the person stays a stereo sound
  await since(() => use('2.1 Music')); const save = async (n, word) => { await p.click('text=Save the current sound'); await p.fill('[aria-label="Preset name"]', n); await wait(150); const t = await p.locator('dialog').innerText(); if (word) await p.click(`dialog >> .plain.go >> text="${word}"`); await wait(500); return t }
  await save('My vinyl', 'Save'); ok('saving in Stereo remembers Stereo', disk().find(x => x.name === 'My vinyl').tuning.mode === 'STEREO')
  // Same name
  const n = disk().length, id = disk().find(x => x.name === 'My vinyl').id; await tab('All controls'); await p.focus('.fader[aria-label="Subwoofer"]'); await p.keyboard.press('ArrowUp'); await wait(700); await tab('Presets')
  let t = await save('  my VINYL ', 'Replace'); ok('says it will replace the old one', t.includes('You already have “My vinyl”'), t); let v = disk(); ok('the same name replaces, whatever the capitals', v.length === n && v.filter(x => x.name === 'My vinyl').length === 1 && v.find(x => x.name === 'My vinyl').id === id, v.map(x => x.name)); ok('with the sound playing now', v.find(x => x.name === 'My vinyl').tuning.values.SSLEVSW === '48', v.find(x => x.name === 'My vinyl').tuning.values.SSLEVSW)
  t = await save('2.1 music'); ok("a built-in name can't be taken", t.includes('comes with the app') && await p.locator('dialog .plain.go').isDisabled()); await p.keyboard.press('Escape'); await wait(300)
  t = await save('Something new', 'Save'); for (let i = 0; i < 20 && disk().length !== n + 1; i++) await wait(250); ok('a new name is simply added', !t.includes('already have') && disk().length === n + 1, [n, disk().map(x => x.name), t])
  // 90s Film Songs
  await since(() => use('raja 1')); await tab('All controls'); await p.click('.modes b:text-is("Dolby Movie")'); await wait(1200); await tab('Presets')
  l = await since(() => use('90s Film Songs')); ok('90s Film Songs uses Auto', mode(l) === 'MSAUTO', l); ok('Dynamic Volume goes to medium', l.includes('PSDYNVOL MED'), l)
  ok('tone is switched on before bass and treble', l.indexOf('PSTONE CTRL ON') >= 0 && l.indexOf('PSTONE CTRL ON') < l.indexOf('PSBAS 51') && l.includes('PSTRE 52'), l); ok('volume, input, levels and distances stay', !l.some(x => /^(MV|SI|SSLEV|SSSDE)/.test(x)), l); ok('and shows as Playing', await playing('90s Film Songs')); await shot('songs-90s')
  l = await since(() => use('raja 1')); ok('a film preset puts tone, evening-out and surround back', l.includes('PSTONE CTRL OFF') && l.includes('PSBAS 50') && l.includes('PSTRE 53') && l.includes('PSDYNVOL OFF') && mode(l) === 'MSDOLBY DIGITAL', l); ok('and shows as Playing', await playing('raja 1'))
  await since(() => use('2.1 Music')); await since(() => use('90s Film Songs')); l = await since(() => use('Audyssey file')); ok('also with a preset that says nothing about tone, after two music presets', l.includes('PSTONE CTRL OFF') && l.includes('PSBAS 50') && l.includes('PSTRE 53') && l.includes('PSDYNVOL OFF') && mode(l) === 'MSDOLBY DIGITAL', l)
  await since(() => use('90s Film Songs')); l = await since(undo); ok('undo puts it all back too', l.includes('PSTONE CTRL OFF') && l.includes('PSTRE 53') && l.includes('PSDYNVOL OFF') && mode(l) === 'MSDOLBY DIGITAL', l)
  // The highlight stays on the chosen preset
  const lit = n => card(n).evaluate(e => e.classList.contains('on')), onlyOne = async () => await p.locator('.preset.on').count() === 1
  await since(() => use('90s Film Songs')); await tab('All controls'); await p.focus('.track[aria-label="Treble"]'); await p.keyboard.press('ArrowRight'); await wait(1300); await tab('Presets'); ok('an adjusted preset stays highlighted', await lit('90s Film Songs') && await onlyOne()); await p.mouse.move(5, 600); await wait(400); await shot('highlight')
  l = await since(() => card('90s Film Songs').getByText('Back to saved').click()); ok('and can go back to how it was saved', l.includes('PSTRE 52') && await card('90s Film Songs').getByText('Back to saved').count() === 0, l)
  // A receiver that keeps reporting its equaliser as on, as the real one does
  r.child.removeAllListeners('exit'); r.stop(); await p.waitForSelector('.offline', { timeout: 5000 }); process.env.PRETEND_GEQ = 'ON'; await r.start(); await p.waitForSelector('.offline', { state: 'detached', timeout: 15000 }); await wait(2500)
  l = await since(() => use('2.1 Music')); l = await since(() => use('90s Film Songs')); ok('highlighted although the receiver keeps its equaliser flag on', await lit('90s Film Songs') && await onlyOne() && await card('90s Film Songs').getByText('Back to saved').count() === 0, l)
  await tab('All controls'); ok('room correction can be chosen then', await p.locator('.page').innerText().then(t => !t.includes("using your own speaker tone")))
  await a.close(); c.end(errs)
})
