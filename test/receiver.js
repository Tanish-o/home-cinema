// A pretend Marantz for practice and tests. It behaves enough like the real one that no real sound is ever changed.
// All values are made up. Everything it is told is printed, one line each.
const net = require('net'), http = require('http')
const state = new Map(), glued = /^(PSMULTEQ:|PSTONE CTRL |MVMAX |MV|MU|PW|SI|MS|ECO|SLP|SPPR |[^ ]+ )(.*)$/
const put = l => { const m = glued.exec(l); if (m) state.set(m[1], m[2]) }
for (const l of ['SPPR 1', 'MV40', 'MVMAX 80', 'PWON', 'MUOFF', 'SIMPLAY', 'MSDOLBY ATMOS', 'SSFUNMPLAY Apple TV', 'SSLFL 120', 'PSMULTEQ:FLAT',
  ...Object.entries({ FL: '52', FR: '515', C: '51', SL: '53', SR: '535', SBL: '50', SBR: '50', FHL: '54', FHR: '54', TRL: '51', TRR: '51', SW: '48' }).map(([k, v]) => `SSLEV${k} ${v}`),
  ...['FRO', 'CEN', 'SUA', 'SBK', 'FRH', 'TPR'].map(k => `SSCFR${k} 090`), ...['FL', 'FR', 'C', 'SL', 'SR', 'SBL', 'SBR', 'FHL', 'FHR', 'TRL', 'TRR', 'SW'].map(k => `SSSDE${k} 0300`),
  'PSDYNEQ OFF', 'PSREFLEV 0', 'PSDYNVOL OFF', 'PSLFC OFF', 'PSCNTAMT 03', 'PSDEH OFF', 'PSLOM OFF', 'PSDRC OFF', 'PSLFE 00', 'PSTONE CTRL OFF', 'PSBAS 50', 'PSTRE 50', 'PSSWR ON', 'PSGEQ OFF', 'PSDELAY 000',
  'ECOOFF', 'SLPOFF', 'SYSDA Dolby Atmos', 'SYSMI Dolby Atmos', 'OPINFASP 22222200022000000000000000022000']) put(l)

// Only this computer can reach it. (A Mac allows port 23 without a password only on the open address.)
const on = process.platform === 'win32' ? '127.0.0.1' : undefined
net.createServer(c => {
  let b = ''; c.setEncoding('utf8'); c.on('error', () => {})
  c.on('data', d => {
    b += d
    for (let i; (i = b.indexOf('\r')) >= 0;) {
      const l = b.slice(0, i); b = b.slice(i + 1)
      if (l.endsWith('?')) { const q = l.slice(0, -1).trim(); for (const [k, v] of state) if (k.trim().startsWith(q)) c.write(k + v + '\r') }
      else { console.log(l); put(l); c.write(l + '\r') }
    }
  })
}).listen(23, on, () => http.createServer((q, r) => {
  if (q.url.includes('set_config')) console.log('WEB ' + q.url.slice(0, 150))
  let x = '<x/>'
  if (q.url.includes('speakers/get_config?type=15')) x = '<Item index="2"><Conn><Value>1</Value></Conn></Item><Item index="5"><Config><Value>5</Value></Config></Item>'
  if (q.url.includes('info/get')) x = '<Resolution><Input>4K 24Hz</Input></Resolution><HDR><Input>Dolby Vision</Input></HDR><PixelDepth><Input>12 bits</Input></PixelDepth>'
  r.end(x)
}).listen(11080, on, () => console.log('-- ready')))
