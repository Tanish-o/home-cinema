// The original presets, and a made-up room so nobody's real measurements are needed.
const ids = ['FL', 'FR', 'C', 'SL', 'SR', 'FHL', 'FHR', 'TRL', 'TRR', 'SW']
exports.presets = require('../src/originals.json').filter(p => !p.builtIn)
const hz = Array.from({ length: 60 }, (_, i) => Math.round(20 * 1000 ** (i / 59)))
exports.room = {
  room: { speakers: Object.fromEntries(ids.map((k, i) => [k, { distance: 2.5 + (i % 3) * 0.3, level: 0, crossover: 80, hz, db: hz.map(h => +(3 * Math.sin(Math.log(h) + i)).toFixed(1)) }])) }
}
