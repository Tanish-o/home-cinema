// Talks to the receiver: a live two-way line, plus its web pages for the few things the line doesn't cover.
const net = require('net'), http = require('http'), dgram = require('dgram')

class ReceiverLink {
  constructor() { this.queue = []; this.gen = 0; this.host = ''; this.address = null; this.ready = false; this.fails = 0; this.wanted = false }
  start(host) { if (host !== this.host) this.address = null; this.host = host; this.wanted = true; this.fails = 0; this.open(host) }
  stop() { this.wanted = false; this.gen++; clearTimeout(this.timer); this.sock?.destroy(); this.sock = null; this.ready = false }
  /** Newer values replace older unsent ones with the same key, so dragging a slider never builds a backlog. */
  send(line, key = line) {
    if (!this.ready) return
    const q = this.queue.find(x => x.key === key)
    if (q) q.line = line; else this.queue.push({ key, line })
    this.pump()
  }
  pump() {
    if (this.pumping || !this.ready || !this.queue.length) return
    this.pumping = true
    this.sock.write(this.queue.shift().line + '\r')
    const g = this.gen
    setTimeout(() => { if (g === this.gen) { this.pumping = false; this.pump() } }, 45)
  }
  open(target) {
    const g = ++this.gen
    clearTimeout(this.timer); this.sock?.destroy(); this.queue = []; this.pumping = false; this.ready = false
    let buf = ''
    const s = this.sock = net.connect({ host: target, port: 23, family: 4, noDelay: true, keepAlive: true, keepAliveInitialDelay: 15000 })
    s.setEncoding('utf8')
    const lost = () => { if (g === this.gen) this.lost() }
    const slow = setTimeout(() => { s.destroy(); lost() }, 5000)
    s.on('connect', () => { clearTimeout(slow); if (g !== this.gen) return; this.ready = true; this.fails = 0; this.address = s.remoteFamily === 'IPv6' ? null : s.remoteAddress; this.onState?.(true); this.pump() })
    s.on('data', d => {
      if (g !== this.gen) return
      buf += d
      let i; while ((i = buf.indexOf('\r')) >= 0) { const l = buf.slice(0, i).replace(/\n/g, ''); buf = buf.slice(i + 1); if (l) this.onLine?.(l) }
    })
    s.on('error', () => {}); s.on('close', () => { clearTimeout(slow); lost() })
  }
  lost() {
    this.gen++; this.ready = false; this.onState?.(false)
    if (!this.wanted) return
    const g = this.gen; this.fails++
    this.timer = setTimeout(async () => {
      if (g !== this.gen) return
      // Some Windows PCs can't look up ".local" names, so try the last address that worked, then ask the network.
      let next = this.host
      if (this.host.endsWith('.local') && this.fails % 2 === 1) next = this.address || (await this.discover?.()) || this.host
      if (g === this.gen && this.wanted) this.open(next)
    }, 1500)
  }
}

/** Asks the home network whether a Denon or Marantz receiver is there. Returns its address, or null. */
function discover(ms = 2500) {
  return new Promise(done => {
    const u = dgram.createSocket({ type: 'udp4', reuseAddr: true }), found = new Set()
    const end = async () => {
      try { u.close() } catch {}
      for (const ip of found) if (await answers(ip)) return done(ip)
      done(null)
    }
    u.on('message', (m, r) => { if (/denon|marantz/i.test(m.toString())) found.add(r.address) })
    u.on('error', () => {})
    u.bind(0, () => {
      for (const st of ['urn:schemas-denon-com:device:ACT-Denon:1', 'urn:schemas-upnp-org:device:MediaRenderer:1'])
        u.send(`M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 1\r\nST: ${st}\r\n\r\n`, 1900, '239.255.255.250', () => {})
    })
    setTimeout(end, ms)
  })
}
/** Only receivers answer on the control port; wireless speakers of the same brand don't. */
const answers = ip => new Promise(ok => {
  const s = net.connect({ host: ip, port: 23 }), t = setTimeout(() => { s.destroy(); ok(false) }, 1500)
  s.on('connect', () => { clearTimeout(t); s.destroy(); ok(true) }); s.on('error', () => { clearTimeout(t); ok(false) })
})

function fetchRaw(host, p) {
  return new Promise((ok, no) => {
    const r = http.get({ host, port: 11080, path: '/ajax/' + p, timeout: 8000 }, res => {
      const parts = []
      res.on('data', d => parts.push(d)); res.on('error', no)
      res.on('end', () => res.statusCode === 200 ? ok(Buffer.concat(parts)) : no(new Error(`The receiver said no (code ${res.statusCode}).`)))
    })
    r.on('timeout', () => r.destroy(new Error('The receiver took too long to answer.'))); r.on('error', no)
  })
}
const areas = new Set(['info', 'speakers', 'audio', 'advanced'])
const enc = s => encodeURIComponent(s).replace(/[-_.!~*'()]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())
const check = (area, type) => { if (!areas.has(area) || !Number.isInteger(type)) throw new Error('Unknown request') }
const web = {
  async get(host, area, type, extra = '') { check(area, type); if (!/^(&opt\d=\d+)*$/.test(extra)) throw new Error('Unknown request'); return (await fetchRaw(host, `${area}/get_config?type=${type}${extra}`)).toString('utf8') },
  async set(host, area, type, xml) { check(area, type); await fetchRaw(host, `${area}/set_config?type=${type}&data=${enc(xml)}`) }
}
const wait = ms => new Promise(r => setTimeout(r, ms))
async function fullBackup(host) {
  const status = async () => (/<Status[^>]*>([^<]*)</.exec(/<Export>[\s\S]*?<\/Export>/.exec(await web.get(host, 'advanced', 16))?.[0] || '') || [])[1]
  await web.set(host, 'advanced', 16, '<Status>6</Status>'); await wait(2000)
  for (let i = 0; i < 50; i++) {
    const s = await status()
    if (s === '4') await web.set(host, 'advanced', 16, '<Status>5</Status>')
    if (s === '5') { const d = await fetchRaw(host, 'local/get_config/config.avr'); if (d.length > 100000) return d; break }
    await wait(1500)
  }
  throw new Error("The receiver didn't finish making the backup. Try again.")
}
module.exports = { ReceiverLink, web, fullBackup, discover }
