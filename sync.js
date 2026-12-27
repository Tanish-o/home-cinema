// Shares presets between copies of this app on the same home network. Runs only while the receiver is connected,
// so a laptop on someone else's Wi-Fi never offers anything.
const dgram = require('dgram'), http = require('http'), os = require('os')
const GROUP = '239.255.77.50', HELLO = 'HOMECINEMA?1', MAX = 1024 * 1024
const home = ip => /^(::ffff:)?(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|127\.)/.test(ip || '')

class Sync {
  constructor({ port, serve, active, offer, receive }) { Object.assign(this, { port, serve, active, offer, receive }); this.peers = new Set() }
  start() {
    if (this.serve) { this.listen(); this.answer() }
    this.timer = setInterval(() => this.look(), 20000); this.look()
  }
  /** The other copy sends its presets here and gets ours back, so one connection syncs both ways. */
  answer() {
    this.server = http.createServer((q, r) => {
      const no = c => { r.writeHead(c); r.end() }
      if (!home(q.socket.remoteAddress) || q.method !== 'POST' || q.url !== '/sync' || q.headers['x-home-cinema'] !== '1' || q.headers.origin) return no(403)
      if (!this.active()) return no(503)
      let b = ''; q.setEncoding('utf8')
      q.on('data', d => { b += d; if (b.length > MAX) q.destroy() })
      q.on('end', () => {
        let m; try { m = JSON.parse(b) } catch { return no(400) }
        const mine = this.offer(); if (!mine || m?.device === mine.device) return no(409)
        r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify(mine)); this.receive(m)
      })
    })
    this.server.on('error', () => {}); this.server.listen(this.port + 1, '0.0.0.0')
  }
  listen() {
    const u = this.udp = dgram.createSocket({ type: 'udp4', reuseAddr: true })
    u.on('error', () => {})
    u.on('message', (m, r) => { if (m.toString() === HELLO && home(r.address) && this.active()) u.send('HOMECINEMA!1', r.port, r.address, () => {}) })
    u.bind(this.port, () => { const join = () => { for (const a of addresses()) try { u.addMembership(GROUP, a.address) } catch {} }; join(); setInterval(join, 60000).unref() })
  }
  look() {
    if (!this.active() || !this.offer()) return
    const u = dgram.createSocket({ type: 'udp4', reuseAddr: true }), done = new Set()
    const go = ip => { if (home(ip) && !done.has(ip)) { done.add(ip); this.swap(ip) } }
    u.on('error', () => {}); u.on('message', (m, r) => { if (m.toString() === 'HOMECINEMA!1') go(r.address) })
    u.bind(0, () => { try { u.setBroadcast(true) } catch {} for (const a of [GROUP, '255.255.255.255', ...addresses().map(broadcast)]) u.send(HELLO, this.port, a, () => {}) })
    setTimeout(() => { try { u.close() } catch {} ; for (const ip of this.peers) go(ip) }, 2500)
  }
  swap(ip) {
    const mine = this.offer(); if (!mine) return
    const q = http.request({ host: ip, port: this.port + 1, path: '/sync', method: 'POST', headers: { 'x-home-cinema': '1', 'content-type': 'application/json' }, timeout: 5000 }, r => {
      let b = ''; r.setEncoding('utf8'); r.on('data', d => { b += d; if (b.length > MAX) r.destroy() })
      r.on('end', () => { if (r.statusCode !== 200) return; try { const m = JSON.parse(b); this.peers.add(ip); this.receive(m) } catch {} })
    })
    q.on('timeout', () => q.destroy()); q.on('error', () => {}); q.end(JSON.stringify(mine))
  }
}
const addresses = () => Object.values(os.networkInterfaces()).flat().filter(a => a.family === 'IPv4' && !a.internal)
const broadcast = a => { const ip = a.address.split('.'), m = a.netmask.split('.'); return ip.map((x, i) => (+x | (~m[i] & 255))).join('.') }
module.exports = { Sync }
