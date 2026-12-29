// The overhead speakers must follow the pair the receiver is set up with, also when that changes while the app is open.
const { open, receiver, checks, run } = require('./lib')
run(async () => {
  const c = checks(), ok = c.ok, r = await receiver(), sent = r.sent, { p, a, errs, shot } = await open({ dir: 'layout' })
  const wait = ms => p.waitForTimeout(ms), tab = t => p.click(`nav >> text=${t}`), since = async (f, ms = 600) => { const n = sent().length; await f(); await wait(ms); return sent().slice(n) }
  const up = l => p.focus(`.fader[aria-label="${l}"]`).then(() => p.keyboard.press('ArrowUp')), has = l => p.locator(`.fader[aria-label="${l}"]`).count()
  const card = n => p.locator('.preset', { has: p.locator(`h2:text-is("${n}")`) })
  let l
  await wait(1500); await shot('top-middle-room'); ok('the short label says which pair', (await p.locator('.tags').innerText()).includes('Top Mid L'))
  await p.click('[aria-label="Open Top Middle Left"]', { force: true }); await wait(1800); ok('the room says Top Middle', (await p.locator('.panel h1').textContent()) === 'Top Middle Left'); ok('it lights up when playing', (await p.locator('.panel .state').textContent()) === 'Receiving sound now'); await shot('top-middle')
  l = await since(() => p.click('text=Play a test sound')); ok('test sound goes to Top Middle Left', l.some(x => x.startsWith('WEB') && decodeURIComponent(x).includes('index="24"')), l); await p.click('text=Stop test sound'); await p.keyboard.press('Escape')
  await tab('All controls'); await wait(300); ok('no Top Rear anywhere', await has('Top Middle Left') === 1 && await has('Top Rear Left') === 0 && !(await p.locator('.page').innerText()).includes('Top rear'))
  l = await since(() => up('Top Middle Left')); ok('fader moves the Top Middle pair', l.includes('SSLEVTML 515') && l.includes('SSLEVTMR 515') && !l.some(x => x.includes('TR')), l)
  l = await since(() => p.selectOption('[aria-label="Top Middle bass handover"]', '80')); ok('bass handover', l.includes('SSCFRTPM 080'), l)
  await tab('Presets'); await wait(300); l = await since(() => card('raja 1').getByText('Use this').click(), 2500)
  ok('an older preset lands on Top Middle', l.includes('SSLEVTML 46') && l.includes('SSLEVTMR 45') && l.includes('SSCFRTPM 100') && !l.some(x => /TR[LR] |TPR/.test(x)), l); ok('and shows as Playing', await card('raja 1').getByText('Playing').count() === 1)
  // Set the receiver up with Top Rear instead
  r.child.removeAllListeners('exit'); r.stop(); await p.waitForSelector('.offline', { timeout: 5000 }); process.env.PRETEND_TOP = 'TR'; await r.start(); await p.waitForSelector('.offline', { state: 'detached', timeout: 15000 }); await wait(2500)
  await tab('All controls'); await wait(300); ok('follows a change to Top Rear', await has('Top Rear Left') === 1 && await has('Top Middle Left') === 0)
  l = await since(() => up('Top Rear Left')); ok('and now moves that pair', l.includes('SSLEVTRL 515') && l.includes('SSLEVTRR 515'), l)
  await tab('Theatre'); await wait(1500); ok('the room follows too', await p.locator('[aria-label="Open Top Rear Left"]').count() === 1)
  await a.close(); c.end(errs)
})
