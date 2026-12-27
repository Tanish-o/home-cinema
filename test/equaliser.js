// The live equaliser on the Live screen: changes must reach the pretend receiver while the slider is still held.
const { open, receiver, checks, run } = require('./lib')
run(async () => {
  const c = checks(), ok = c.ok, r = await receiver(), sent = r.sent, { a, p, errs, shot } = await open({ dir: 'equaliser' })
  const wait = ms => p.waitForTimeout(ms), eq = l => l.filter(x => x.startsWith('EQ ')), since = async (f, ms = 1500) => { const n = sent().length; await f(); await wait(ms); return sent().slice(n) }
  const band = b => p.locator(`.fader[aria-label="${b} equaliser"]`), press = (b, k) => band(b).focus().then(() => p.keyboard.press(k)), last = (l, n) => eq(l).filter(x => x.startsWith(`EQ ${n} `)).at(-1)
  let l
  await p.click('nav >> text=Live'); await wait(300); ok('sliders stay hidden until it is on', await band('1kHz').count() === 0)
  l = await since(async () => { await p.click('text=Use the equaliser'); await p.click('dialog >> text=Use my own >> nth=-1') }, 2500); ok('asks, switches on, writes nothing yet', l.includes('PSGEQ ON') && l.includes('PSMULTEQ:OFF') && !eq(l).length, l)
  l = await since(() => press('1kHz', 'ArrowUp')); ok('All moves every speaker that is on', eq(l).length === 9 && last(l, 0) === 'EQ 0 0,0,0,0,5,0,0,0,0' && !last(l, 5), l); ok('and keeps their differences', last(l, 2) === 'EQ 2 0,-10,-20,0,5,0,0,0,0', l)
  await p.click('.choice >> text="Fronts"'); await wait(400); await band('8kHz').scrollIntoViewIfNeeded(); const b = await band('8kHz').boundingBox(), x = b.x + b.width / 2, y = v => b.y + b.height * (6 - v) / 18
  const n = sent().length; await p.mouse.move(x, y(0)); await p.mouse.down(); for (let v = 0; v >= -6; v -= 0.25) { await p.mouse.move(x, y(v)); await wait(45) }
  const held = eq(sent().slice(n)); ok('the sound changes while the slider is held', held.length >= 4, held); await p.mouse.up(); await wait(900); l = sent().slice(n)
  ok('ends exactly where it was left', last(l, 0) === 'EQ 0 0,0,0,0,5,0,0,-60,0' && last(l, 1) === 'EQ 1 0,0,0,0,5,0,0,-60,0', eq(l).slice(-4)); ok('never floods the receiver', eq(l).length < 60, eq(l).length); ok('only the fronts moved', eq(l).every(q => /^EQ [01] /.test(q)), l); await shot('equaliser')
  l = await since(() => p.click('footer >> text=Undo'), 2500); ok('one undo takes back the whole drag', last(l, 0) === 'EQ 0 0,0,0,0,5,0,0,0,0', eq(l))
  l = await since(() => band('1kHz').dblclick()); ok('double-click sets one slider to 0', last(l, 0) === 'EQ 0 0,0,0,0,0,0,0,0,0', l)
  await p.click('.right >> [role=radio] >> nth=1'); await p.waitForSelector('.banner', { timeout: 6000 }); await wait(1500); l = await since(() => press('1kHz', 'ArrowUp')); ok('Preset 2 refuses the equaliser', !l.length, l)
  await p.click('.right >> [role=radio] >> nth=0'); await wait(2500); await p.locator('text=Use the equaliser').click(); await wait(600); ok('switching off brings room correction back', sent().slice(-12).includes('PSMULTEQ:FLAT') && await band('1kHz').count() === 0, sent().slice(-12))
  await a.close(); c.end(errs)
})
