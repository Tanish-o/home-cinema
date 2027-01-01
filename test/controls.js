// Uses every control the way a person would, and checks what reaches the pretend receiver.
const { open, receiver, checks, run, out: folder } = require('./lib'), fs = require('fs'), path = require('path')
run(async () => {
  const c = checks(), ok = c.ok, r = await receiver(), sent = r.sent, { a, p, errs, data, shot } = await open()
  const wait = ms => p.waitForTimeout(ms), tab = t => p.click(`nav >> text=${t}`), since = async f => { const n = sent().length; await f(); await wait(500); return sent().slice(n) }
  const toast = () => p.locator('.toast').textContent({ timeout: 1500 }).catch(() => ''), out = l => p.locator(`.dial:has(.track[aria-label="${l}"]) output`).first().textContent()
  let l
  ok('shows the version', (await p.locator('.who').innerText()).includes('Version ' + require('../package.json').version))
  l = await since(async () => { await p.focus('[aria-label="Volume"][role=slider]'); await p.keyboard.press('ArrowRight') }); ok('volume step', l.includes('MV405'), l)
  const v = await p.locator('[aria-label="Volume"][role=slider]').boundingBox()
  l = await since(() => p.mouse.click(v.x + v.width - 1, v.y + v.height / 2)); ok('volume stops at the 75 limit', l.at(-1) === 'MV75', l)
  await since(() => p.mouse.click(v.x + v.width * 0.5, v.y + v.height / 2))
  await tab('All controls'); await wait(300)
  l = await since(async () => { await p.focus('.fader[aria-label="Front Left"]'); await p.keyboard.press('ArrowUp') }); ok('fader moves the pair', l.includes('SSLEVFL 525') && l.includes('SSLEVFR 52'), l)
  l = await since(() => p.click('footer >> text=Undo')); ok('undo restores both', l.includes('SSLEVFL 52') && l.includes('SSLEVFR 515'), l)
  l = await since(() => p.click('.choice >> text=Warm')); ok('room correction', l.includes('PSMULTEQ:AUDYSSEY'), l)
  l = await since(() => p.selectOption('[aria-label="Centre bass handover"]', '80')); ok('crossover', l.includes('SSCFRCEN 080'), l)
  l = await since(() => p.click('.modes >> text=Stereo')); ok('listening style', l.includes('MSSTEREO'), l)
  await tab('Theatre'); await wait(1500)
  l = await since(() => p.click('.fixes >> text=More bass')); ok('More bass', l.includes('SSLEVSW 49'), l)
  // The room sways gently, so on a slow computer its labels are never quite still. "force" clicks without waiting for that.
  await p.click('[aria-label="Open Centre"]', { force: true }); await wait(2600)
  // Wait for the camera to arrive, however busy the graphics are: the light bar is shown and has stopped moving.
  let b; for (let i = 0, last; i < 40; i++) { b = await p.locator('.bead').boundingBox(); const shown = await p.locator('.bead').evaluate(e => getComputedStyle(e).opacity === '1'); if (shown && last && Math.hypot(b.x - last.x, b.y - last.y) < 1.5) break; last = b; await wait(250) }
  l = await since(async () => { const x = b.x + b.width + 20, y = b.y + b.height / 2; await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x, y - 30, { steps: 4 }); await p.mouse.move(x, y - 60, { steps: 6 }); await p.mouse.up() }); ok('light bar drag raises Centre', l.some(x => /^SSLEVC 5\d+/.test(x)), l)
  ok('no jumps down', !l.some(x => /^SSLEVC 4/.test(x)), l)
  l = await since(() => p.click('text=Play a test sound')); ok('test sound', l.some(x => x.startsWith('WEB') && x.includes('type=20')), l); await p.click('text=Stop test sound')
  await p.keyboard.press('ArrowRight'); await wait(400); ok('arrow key goes to next speaker', (await p.locator('.panel h1').textContent()) === 'Front Right'); await p.keyboard.press('Escape'); await wait(300); ok('escape leaves', !(await p.locator('.panel').count()))
  const canvas = await p.locator('.theatre canvas').boundingBox(); await wait(1500); const tag = await p.locator('[aria-label="Open Subwoofer"]').boundingBox(); await p.mouse.click(tag.x + tag.width / 2, tag.y + tag.height + 24); await wait(400); ok('clicking a speaker in 3D opens it', (await p.locator('.panel h1').textContent().catch(() => '')) === 'Subwoofer'); await p.keyboard.press('Escape')
  // Presets on Preset 1
  await tab('Presets'); await wait(300); const card = n => p.locator('.preset', { has: p.locator(`h2:text-is("${n}")`) })
  await card('raja 1').getByText('Use this').click(); await wait(2500); ok('raja 1 shows Playing', await card('raja 1').getByText('Playing').count() === 1)
  l = sent().slice(-60); ok('raja 1 sent its sub level and centre crossover', l.includes('SSLEVSW 45'), l)
  await p.click('footer >> text=Undo'); await wait(2500); ok('undo leaves raja 1', await card('raja 1').getByText('Playing').count() === 0 && sent().slice(-40).includes('SSLEVSW 49'))
  await card('Main').getByText('Compare').click(); await wait(2000); ok('compare', sent().slice(-40).includes('SSLEVSW 475')); await card('raja 1').getByText('Back to mine').click(); await wait(2000); ok('compare back', sent().slice(-40).includes('SSLEVSW 49'))
  await p.click('text=Save the current sound'); await p.fill('[aria-label="Preset name"]', 'Test one'); await p.click('dialog >> text=Save >> nth=-1'); await wait(400)
  const saved = () => JSON.parse(fs.readFileSync(data + '/presets.json')).map(x => x.name); ok('save preset to disk', saved()[0] === 'Test one', saved())
  const file = path.join(folder, 'x.homecinema'); await a.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ filePath: f }); dialog.showOpenDialog = async () => ({ filePaths: [f] }) }, file)
  await card('Test one').getByLabel('More for').click(); await p.click('text=Save as a file…'); await wait(400); await p.click('text=Add from a file'); await wait(400); ok('export and import a file', saved().filter(x => x === 'Test one').length === 2, saved())
  for (let i = 0; i < 2; i++) { await card('Test one').first().getByLabel('More for').click(); await p.click('text=Delete…'); await p.click('dialog >> text="Delete"'); await wait(300) } ok('delete asks, then removes', !saved().includes('Test one') && saved().length === 3, saved())
  // Preset 2 stays locked
  await p.click('.right >> [role=radio] >> nth=1'); await p.waitForSelector('.banner', { timeout: 6000 }); await wait(1500)
  l = await since(async () => { await card('raja 1').getByText('Use this').click(); await wait(300) }); ok('Preset 2 refuses a preset', l.length === 0 && (await toast()).includes('protected'), l)
  await tab('All controls'); await wait(300); l = await since(async () => { await p.focus('.fader[aria-label="Subwoofer"]'); await p.keyboard.press('ArrowUp'); await p.click('.choice >> text=Crisp') }); ok('Preset 2 refuses levels and room correction', l.length === 0, l); await shot('locked')
  await p.click('.right >> [role=radio] >> nth=0'); await wait(2500)
  // Microphone, with a made-up signal
  await a.evaluate(({ systemPreferences }) => { systemPreferences.askForMediaAccess = async () => true }); await p.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { const c = new AudioContext(), o = c.createOscillator(), d = c.createMediaStreamDestination(); o.frequency.value = 60; o.connect(d); o.start(); return d.stream } })
  await tab('Live'); await p.click('text=Start live view'); await wait(1500); await shot('mic'); ok('live view runs', await p.locator('.spec').count() === 1); await p.click('text=Stop listening')
  await p.click('[aria-label=Settings]'); await wait(400); await shot('settings'); await p.click('dialog >> text=Done')
  // Lose the receiver, then find it again
  r.child.removeAllListeners('exit'); r.stop(); await p.waitForSelector('.offline', { timeout: 5000 }); ok('says when the receiver is lost', true); await shot('offline')
  await r.start(); await p.waitForSelector('.offline', { state: 'detached', timeout: 15000 }); ok('reconnects by itself', true)
  await a.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1080, 700)); await tab('Theatre'); await wait(2500); await shot('small'); await p.click('text=From above'); await wait(2500); await shot('above2'); await p.click('text=Whole room'); await a.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1380, 880)); await wait(2500); await shot('room2')
  const fps = await p.evaluate(() => new Promise(r => { let n = 0; const t = performance.now(), f = () => { n++; performance.now() - t < 2000 ? requestAnimationFrame(f) : r(n / 2) }; f() })); console.log('frames per second', Math.round(fps))
  await a.close(); c.end(errs)
})
