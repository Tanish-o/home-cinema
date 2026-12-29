// A pretend Marantz for practice and tests. It behaves enough like the real one that no real sound is ever changed.
// All values are made up. Everything it is told is printed, one line each.
const net = require('net'), http = require('http')
const state = new Map(), glued = /^(PSMULTEQ:|PSTONE CTRL |PSCINEMA EQ\.|MVMAX |MV|MU|PW|SI|MS|ECO|SLP|SPPR |[^ ]+ )(.*)$/
const top = process.env.PRETEND_TOP || 'TM' // which overhead pair it is set up with
const put = l => { const m = glued.exec(l); if (m) state.set(m[1], m[2]) }
/** Like the real one: Auto turns into Stereo for two-channel music, and bass and treble don't move while Tone control is off.
 *  It also ignores being told to switch its equaliser off while room correction is on. */
const take = l => { if (l === 'MSAUTO') l = 'MSSTEREO'; if (l === 'PSGEQ OFF' && state.get('PSMULTEQ:') !== 'OFF') l = 'PSGEQ ' + state.get('PSGEQ '); const m = /^(PSBAS |PSTRE )/.exec(l); if (m && state.get('PSTONE CTRL ') !== 'ON') return m[1] + state.get(m[1]); put(l); return l }
for (const l of ['SPPR 1', 'MV40', 'MVMAX 80', 'PWON', 'MUOFF', 'SIMPLAY', 'MSDOLBY ATMOS', 'SSFUNMPLAY Apple TV', 'SSLFL 120', 'PSMULTEQ:FLAT',
  ...Object.entries({ FL: '52', FR: '515', C: '51', SL: '53', SR: '535', SBL: '50', SBR: '50', FHL: '54', FHR: '54', [top + 'L']: '51', [top + 'R']: '51', SW: '48' }).map(([k, v]) => `SSLEV${k} ${v}`),
  ...['FRO', 'CEN', 'SUA', 'SBK', 'FRH', 'TPM', 'TPR'].map(k => `SSCFR${k} 090`), ...['FL', 'FR', 'C', 'SL', 'SR', 'SBL', 'SBR', 'FHL', 'FHR', 'TML', 'TMR', 'TRL', 'TRR', 'SW'].map(k => `SSSDE${k} 0300`),
  'PSCINEMA EQ.OFF', 'PSDYNEQ OFF', 'PSREFLEV 0', 'PSDYNVOL OFF', 'PSLFC OFF', 'PSCNTAMT 03', 'PSDEH OFF', 'PSLOM OFF', 'PSDRC OFF', 'PSLFE 00', 'PSTONE CTRL OFF', 'PSBAS 50', 'PSTRE 50', 'PSSWR ON', 'PSGEQ ' + (process.env.PRETEND_GEQ || 'OFF'), 'PSDELAY 000',
  'ECOOFF', 'SLPOFF', 'SYSDA Dolby Atmos', 'SYSMI Dolby Atmos', 'OPINFASP 22222200022' + '0'.repeat(top === 'TR' ? 16 : 14) + '22' + '0'.repeat(top === 'TR' ? 3 : 5), ...['FL', 'FR', 'C', 'SW', 'SL', 'SR', 'FHL', 'FHR', top + 'L', top + 'R'].map(k => `CV${k} 50`)]) put(l)

// Tone of each speaker, in tenths of a dB. The centre starts with a made-up shape, so tests can tell if it gets lost.
const bands = ['63Hz', '125Hz', '250Hz', '500Hz', '1kHz', '2kHz', '4kHz', '8kHz', '16kHz'], tones = { 2: [0, -10, -20, 0, 0, 0, 0, 0, 0] }
const toneOf = c => tones[c] ||= Array(9).fill(0)

// Only this computer can reach it. (A Mac allows port 23 without a password only on the open address.)
const on = process.platform === 'win32' ? process.env.PRETEND_HOST || '127.0.0.1' : undefined
net.createServer(c => {
  let b = ''; c.setEncoding('utf8'); c.on('error', () => {})
  c.on('data', d => {
    b += d
    for (let i; (i = b.indexOf('\r')) >= 0;) {
      const l = b.slice(0, i); b = b.slice(i + 1)
      if (l.endsWith('?')) { const q = l.slice(0, -1).trim(); for (const [k, v] of state) if (k.trim().startsWith(q)) c.write(k + v + '\r'); if (q === 'CV') c.write('CVEND\r') }
      else { console.log(l); c.write(take(l) + '\r') }
    }
  })
}).listen(23, on, () => http.createServer((q, r) => {
  if (q.url.includes('set_config')) console.log('WEB ' + q.url.slice(0, 150))
  let x = '<x/>'
  const u = new URL(q.url, 'http://x'), w = u.searchParams
  if (u.pathname === '/ajax/audio/set_config' && w.get('type') === '10') {
    const d = w.get('data') || '', c = /<Channel>(\d+)</.exec(d)
    if (c) { tones[c[1]] = bands.map(b => +(new RegExp(`<Eq${b}>(-?\\d+)<`).exec(d) || [0, 0])[1]); console.log(`EQ ${c[1]} ${tones[c[1]]}`) }
  }
  if (u.pathname === '/ajax/audio/get_config' && w.get('type') === '10') { const c = w.get('opt1'); x = `<Channel>${c}</Channel>` + bands.map((b, i) => `<Eq${b}>${toneOf(c)[i]}</Eq${b}>`).join('') }  if (q.url.includes('speakers/get_config?type=15')) x = '<Item index="2"><Conn><Value>1</Value></Conn></Item><Item index="5"><Config><Value>5</Value></Config></Item>'
  if (q.url.includes('info/get')) x = '<Resolution><Input>4K 24Hz</Input></Resolution><HDR><Input>Dolby Vision</Input></HDR><PixelDepth><Input>12 bits</Input></PixelDepth>'
  r.end(x)
}).listen(11080, on, () => console.log('-- ready')))
