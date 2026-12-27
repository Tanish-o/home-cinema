// Uses the Clarity screen the way a person would, and checks what reaches the pretend receiver.
const { open, receiver, checks, run } = require('./lib')
run(async () => {
  const c = checks(), ok = c.ok, r = await receiver(), sent = r.sent, { a, p, errs, shot } = await open({ dir: 'clarity' })
  const wait = ms => p.waitForTimeout(ms), tab = t => p.click(`nav >> text=${t}`), since = async (f, ms = 600) => { const n = sent().length; await f(); await wait(ms); return sent().slice(n) }
  const out = l => p.locator(`.dial:has(.track[aria-label="${l}"]) output`).first().textContent(), step = async (l, k) => { await p.focus(`.track[aria-label="${l}"]`); await p.keyboard.press(k) }
  const toast = () => p.locator('.toast').textContent({ timeout: 1500 }).catch(() => ''), eq = l => l.filter(x => x.startsWith('EQ '))
  let l
  await tab('Clarity'); await wait(400)
  l = await since(() => p.click('.modes >> text=Late night')); ok('starting point sets its values', ['PSDEH MED', 'PSDYNVOL HEV', 'PSDRC MID', 'PSLFC ON'].every(x => l.includes(x)), l)
  ok('starting point leaves volume and speaker levels alone', !l.some(x => /^(MV|SSLEV)/.test(x)), l); ok('starting point is marked', await p.locator('.modes .on').textContent().then(t => t.startsWith('Late night')))
  l = await since(() => p.click('footer >> text=Undo')); ok('one undo takes it all back', ['PSDEH OFF', 'PSDYNVOL OFF', 'PSDRC OFF', 'PSLFC OFF'].every(x => l.includes(x)), l)
  l = await since(() => step('Voice loudness', 'ArrowRight')); ok('voice loudness moves the centre', l.includes('SSLEVC 515'), l)
  await shot('clarity')
  // Fine-tuning. The pretend centre speaker already has a shape, which must survive.
  l = await since(async () => { await p.click('text=Use my own fine-tuning'); await p.click('dialog >> text=Use my own >> nth=-1') }, 2500); ok('fine-tuning asks, then switches on', l.includes('PSMULTEQ:OFF') && l.includes('PSGEQ ON'), l)
  ok('nothing is written just by switching on', !eq(l).length, l); ok('shows what the receiver has', await out('Fullness') === '−1.5 dB', await out('Fullness'))
  l = eq(await since(() => step('Voice clarity', 'ArrowRight'))); ok('voice clarity moves only its own tones', l.length === 1 && l[0] === 'EQ 2 0,-10,-20,0,0,5,5,0,0', l)
  await p.click('.choice >> text="Fronts"'); await wait(400); l = eq(await since(() => step('Sparkle', 'ArrowLeft'))); ok('fronts move as a pair', l.length === 2 && l.includes('EQ 0 0,0,0,0,0,0,0,-5,-5') && l.includes('EQ 1 0,0,0,0,0,0,0,-5,-5'), l)
  await shot('clarity-tuned')
  l = eq(await since(() => p.click('footer >> text=Undo'), 2500)); ok('undo restores the tone', l.includes('EQ 0 0,0,0,0,0,0,0,0,0'), l)
  await p.click('.choice >> text="Centre"'); await wait(300); l = eq(await since(() => p.click('text=Set these speakers back to 0'))); ok('reset clears one group', l.length === 1 && l[0] === 'EQ 2 0,0,0,0,0,0,0,0,0', l)
  l = await since(() => p.click('.modes >> text=Full detail')); ok('starting point keeps fine-tuning on', !l.some(x => x.startsWith('PSMULTEQ:') || x.startsWith('PSGEQ')), l)
  // Preset 2 stays locked
  await p.click('.right >> [role=radio] >> nth=1'); await p.waitForSelector('.banner', { timeout: 6000 }); await wait(1500)
  l = await since(() => p.click('.modes >> text=Late night')); ok('Preset 2 refuses a starting point', l.length === 0 && (await toast()).includes('protected'), l)
  l = await since(async () => { await step('Voice loudness', 'ArrowRight'); if (await p.locator('.track[aria-label="Fullness"]').count()) await step('Fullness', 'ArrowRight') }); ok('Preset 2 refuses fine-tuning', l.length === 0, l)
  await a.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1080, 700)); await wait(700); await shot('clarity-small')
  ok('tabs fit in the smallest window', await p.evaluate(() => { const n = document.querySelector('nav').getBoundingClientRect(), w = document.querySelector('.who').getBoundingClientRect(), r = document.querySelector('.right .choice').getBoundingClientRect(); return n.left >= w.right - 1 && n.right <= r.left + 1 && document.documentElement.scrollWidth <= innerWidth }))
  await a.close(); c.end(errs)
})
