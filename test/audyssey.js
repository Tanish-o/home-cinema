// Adding an Audyssey file: what is read from it, what the person sees first, and what reaches the pretend receiver.
const { open, receiver, checks, run, out } = require('./lib'), { readAudyssey } = require('../audyssey'), fs = require('fs'), path = require('path')
// A made-up room: one echo gives the sound a shape.
const heard = () => { const a = Array(16384).fill('0'); a[300] = '1'; a[420] = '0.5'; return { 0: a, 1: a } }, click = () => { const a = Array(16384).fill('0'); a[0] = '1'; return { 0: a } }
const ch = (commandId, customLevel, customDistance, customCrossover, more) => ({ commandId, customLevel, customDistance, customCrossover, customSpeakerType: 'S', trimAdjustment: '0.0', channelReport: { distance: 0 }, responseData: heard(), ...more })
const file = (name, d) => { const f = path.join(out, name + '.ady'); fs.writeFileSync(f, typeof d === 'string' ? d : JSON.stringify(d)); return f }
const full = { title: 'Made up', targetModelName: 'Marantz CINEMA 50', detectedChannels: [ch('FL', -1.2, 2.986, '80'), ch('FR', -0.9, 2.915, '80'), ch('C', -4.13, 2.7, '90'), ch('SLA', '-2.0', '2.54', '90'), ch('SRA', '-2.1', '2.41', '90'), ch('TRL', -4.1, 2.42, '10'), ch('TRR', -14, 2.41, '10'), ch('SW1', 5.43, 12.39)] }
run(async () => {
  const c = checks(), ok = c.ok
  let d = readAudyssey(JSON.stringify(full)); ok('reads loudness, distance and handover', d.speakers.C.level === -4.13 && d.speakers.C.distance === 2.7 && d.speakers.C.crossover === 90); ok('surrounds and sub get their usual names', d.speakers.SL.level === -2 && d.speakers.SW.distance === 12.39 && d.speakers.SW.crossover === undefined)
  ok('"10" means 100 Hz', d.speakers.TRL.crossover === 100); ok('measurements become a small curve', d.speakers.FL.hz.length === d.speakers.FL.db.length && d.speakers.FL.hz.length < 500 && d.speakers.FL.db.every(Number.isFinite))
  d = readAudyssey(JSON.stringify({ detectedChannels: [{ commandId: 'FL', trimAdjustment: '-2.5', channelReport: { distance: 3.1 }, customCrossover: 'F', responseData: click() }] })); ok("falls back to Audyssey's own values", d.speakers.FL.level === -2.5 && d.speakers.FL.distance === 3.1 && d.speakers.FL.crossover === undefined); ok('a placeholder is not shown as a measurement', !d.speakers.FL.hz)
  ok('refuses other files', readAudyssey('hello') === null && readAudyssey('{}') === null && readAudyssey('{"detectedChannels":[null,{"commandId":"<b>"}]}') === null)

  const r = await receiver(), sent = r.sent, { a, p, errs, data, shot } = await open({ dir: 'audyssey' }), wait = ms => p.waitForTimeout(ms), since = async (f, ms = 600) => { const n = sent().length; await f(); await wait(ms); return sent().slice(n) }
  const pick = async f => { await a.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }) }, f); await p.click('text=Add an Audyssey file'); await wait(900) }, sheet = () => p.locator('dialog').innerText(), first = () => p.locator('.preset h2').first().textContent()
  const readable = f => JSON.parse(fs.readFileSync(path.join(data, f)))
  await p.click('nav >> text=Presets'); await wait(300); let l = await since(() => pick(file('Made up room', full))), t = await sheet()
  ok('shows the file first and sends nothing', t.includes('Made up room') && t.includes('Front Left') && !l.length, l); ok('says the overhead pair moves', t.includes('Top Rear') && t.includes('Top Middle Left')); ok('says loudness was limited', t.includes('beyond 12 dB')); await shot('audyssey-review')
  await p.click('dialog >> text=Cancel'); await wait(300); ok('cancel keeps nothing', await first() === 'raja 1' && !readable('presets.json').some(x => x.name === 'Made up room'))
  await pick(path.join(out, 'Made up room.ady')); l = await since(() => p.click('dialog >> text=Save and use now'), 2500)
  ok('sends the settings', ['SSLEVFL 49', 'SSLEVC 46', 'SSLEVSW 555', 'SSLEVTML 46', 'SSLEVTMR 38', 'SSSDEFL 0299', 'SSSDESW 1239', 'SSCFRFRO 080', 'SSCFRTPM 100'].every(x => l.includes(x)), l); ok('leaves volume and everything else alone', l.every(x => /^SS(LEV|SDE|CFR)/.test(x)), l)
  ok('is saved and shows as Playing', await first() === 'Made up room' && await p.locator('.preset').first().getByText('Playing').count() === 1); ok('measurements are kept', readable('room.json').room.speakers.FL.hz.length === 72 && readable('room.json').room.speakers.FL.distance === 2.99 && readable('room.json').room.speakers.TRL.distance === 2.42)
  l = await since(() => p.click('footer >> text=Undo'), 2500); ok('one undo puts the old sound back', l.includes('SSLEVFL 52') && l.includes('SSLEVTML 51') && l.includes('SSSDESW 0300'), l)
  // Only measurements, and a file for another receiver
  const n = readable('presets.json').length; l = await since(async () => { await pick(file('Only heard', { detectedChannels: ['FL', 'FR', 'C'].map(k => ({ commandId: k, responseData: heard() })) })); ok('says there are no settings', (await sheet()).includes("won't change")); await p.click('dialog >> text=Add measurements') }); ok('measurements alone change no sound', !l.length && readable('presets.json').length === n, l)
  await pick(file('Other', { ...full, targetModelName: 'Denon X3800H' })); ok('warns about another receiver', (await sheet()).includes('Denon X3800H')); await p.keyboard.press('Escape'); await wait(300)
  await pick(file('Broken', 'not a file')); ok('explains a file it cannot read', (await p.locator('.toast').textContent()).includes("isn't an Audyssey file") && !(await p.locator('dialog').count()))
  // Preset 2 stays locked
  await p.click('.right >> [role=radio] >> nth=1'); await p.waitForSelector('.banner', { timeout: 6000 }); await wait(1500); await pick(path.join(out, 'Made up room.ady')); l = await since(() => p.click('dialog >> text=Save and use now')); ok('Preset 2 refuses it', !l.length && (await p.locator('.toast').textContent()).includes('protected'), l)
  await a.close(); c.end(errs)
})
