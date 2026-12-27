// Made-up presets and room, so tests never need anyone's real ones.
const ids = ['FL', 'FR', 'C', 'SL', 'SR', 'FHL', 'FHR', 'TRL', 'TRR', 'SW']
const preset = (n, name, note, levels, eq) => ({
  id: `00000000-0000-4000-8000-00000000000${n}`, name, icon: 'star.fill', note, created: 1, builtIn: false,
  tuning: { values: { 'PSMULTEQ:': eq, PSDYNEQ: 'OFF', PSDYNVOL: 'OFF', SSCFRFRO: '080', SSCFRCEN: '080', ...Object.fromEntries(ids.map((k, i) => ['SSLEV' + k, levels.split(' ')[i]])) } }
})
exports.presets = [
  preset(1, 'Sample one', 'Quiet and clear.', '49 49 47 48 48 51 51 47 47 45', 'AUDYSSEY'),
  preset(2, 'Sample two', 'Saved by you', '52 52 50 53 53 55 55 51 51 47', 'FLAT'),
  preset(3, 'Sample three', 'Saved by you', '53 53 51 52 52 54 54 50 50 475', 'FLAT')
]
const hz = Array.from({ length: 60 }, (_, i) => Math.round(20 * 1000 ** (i / 59)))
exports.room = {
  room: { speakers: Object.fromEntries(ids.map((k, i) => [k, { distance: 2.5 + (i % 3) * 0.3, level: 0, crossover: 80, hz, db: hz.map(h => +(3 * Math.sin(Math.log(h) + i)).toFixed(1)) }])) },
  library: [{ ...preset(8, 'Built-in one', 'Original.', '50 50 48 49 49 52 52 48 48 44', 'AUDYSSEY'), builtIn: true }, { ...preset(9, 'Built-in two', 'From a file.', '51 51 49 50 50 52 52 48 48 46', 'FLAT'), builtIn: true }]
}
