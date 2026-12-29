// Two people with the app open at once. The pretend receiver announces nothing to the other app, which is the worst case.
const { open, receiver, checks, run } = require('./lib')
run(async () => {
  const c = checks(), ok = c.ok, r = await receiver(), sent = r.sent, A = await open({ dir: 'two-a' })
  // Leave the 3D room first: drawing it without a graphics card, as on GitHub, leaves too little for the second window to start.
  await A.p.click('nav >> text=All controls'); const B = await open({ dir: 'two-b' })
  const tab = (x, t) => x.p.click(`nav >> text=${t}`).then(() => x.p.waitForTimeout(300)), press = (x, sel, k) => x.p.focus(sel).then(() => x.p.keyboard.press(k)), val = (x, l) => x.p.locator(`[aria-label="${l}"]`).first().getAttribute('aria-valuenow'), card = (x, n) => x.p.locator('.preset', { has: x.p.locator(`h2:text-is("${n}")`) })
  const until = async f => { const t = Date.now(); while (Date.now() - t < (process.env.CI ? 40000 : 14000)) { if (await f()) return true; await B.p.waitForTimeout(250) } return false }, lit = (x, n) => card(x, n).evaluate(e => e.classList.contains('on')), on = (x, t) => x.p.locator('.choice', { hasText: 'Heavy' }).first().locator(`text="${t}"`).getAttribute('aria-checked')
  await tab(A, 'All controls'); await tab(B, 'All controls'); const was = await val(B, 'Centre')
  await press(A, '.fader[aria-label="Centre"]', 'ArrowUp'); await A.p.locator('.choice', { hasText: 'Heavy' }).first().locator('text="Heavy"').click(); await A.p.click('text=Tone control'); await A.p.waitForTimeout(300); await press(A, '.track[aria-label="Bass"]', 'ArrowRight')
  ok('a speaker level shows on the other app', await until(async () => await val(B, 'Centre') !== was && await val(B, 'Centre') === await val(A, 'Centre')), [was, await val(A, 'Centre'), await val(B, 'Centre')])
  ok('so do choices', await until(async () => await on(B, 'Heavy') === 'true')); ok('and tone', await until(async () => await val(B, 'Bass') === '1'), await val(B, 'Bass'))
  await A.p.locator('.modes b:text-is("Stereo")').click(); ok('and the listening style', await until(async () => await B.p.locator('.modes button.on b').textContent().catch(() => '') === 'Stereo'))
  // Presets, both ways
  await tab(A, 'Presets'); await tab(B, 'Presets'); await card(A, 'raja 1').getByText('Use this').click(); ok('a preset chosen on one is highlighted on the other', await until(() => lit(B, 'raja 1')))
  await card(B, 'Main').getByText('Use this').click(); ok('and the other way round', await until(() => lit(A, 'Main')) && await A.p.locator('.preset.on').count() === 1); await card(A, '90s Film Songs').getByText('Use this').click(); ok('also a small music preset', await until(() => lit(B, '90s Film Songs')) && await B.p.locator('.preset.on').count() === 1)
  await A.p.waitForTimeout(3500); ok('the one who chose keeps it', await lit(A, '90s Film Songs')); await A.shot('two-a'); await B.shot('two-b')
  // Equaliser
  const eqOn = async x => { await tab(x, 'Live'); if (await x.p.locator('.fader[aria-label="1kHz equaliser"]').count()) return; await x.p.click('text=Use the equaliser'); await x.p.click('dialog >> text=Use my own >> nth=-1') }
  await eqOn(A); await A.p.waitForTimeout(2500); await tab(B, 'Live'); const band = '1kHz equaliser'; ok('the equaliser opens on the other app too', await until(async () => await B.p.locator(`.fader[aria-label="${band}"]`).count() === 1)); await B.p.waitForTimeout(1500)
  await press(A, `.fader[aria-label="${band}"]`, 'ArrowUp'); ok('and its sliders follow', await until(async () => +(await val(B, band)) === 0.5), await val(B, band))
  // Moving a slider is never pulled back by the checking
  await tab(A, 'All controls'); await A.p.focus('.fader[aria-label="Subwoofer"]'); const start = +(await val(A, 'Subwoofer')), n = sent().length; let back = 0, last = start
  for (let i = 0; i < 16; i++) { await A.p.keyboard.press('ArrowDown'); await A.p.waitForTimeout(180); const v = +(await val(A, 'Subwoofer')); if (v > last) back++; last = v } ok('a slider being moved never jumps back', !back && last === start - 8, [start, last, back]); ok('nothing is sent by just looking', !sent().slice(n).some(l => !l.startsWith('SSLEVSW')), sent().slice(n))
  await A.a.close(); await B.a.close(); c.end([...A.errs, ...B.errs])
})
