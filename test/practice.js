// Opens the app with the pretend receiver, for trying changes by hand. Nothing here can reach the real one.
const { receiver, out } = require('./lib'), sample = require('./sample'), { spawn } = require('child_process'), fs = require('fs'), path = require('path')
receiver().then(() => {
  const data = path.join(out, 'practice'); fs.mkdirSync(data, { recursive: true })
  if (!fs.existsSync(data + '/presets.json')) { fs.writeFileSync(data + '/presets.json', JSON.stringify(sample.presets)); fs.writeFileSync(data + '/room.json', JSON.stringify(sample.room)) }
  spawn(require('electron'), [path.join(__dirname, '..')], { stdio: 'inherit', env: { ...process.env, HOMECINEMA_DATA: data, HOMECINEMA_HOST: '127.0.0.1', HOMECINEMA_SYNC: '48970' } }).on('exit', () => process.exit())
}, e => { console.log(e.message); process.exit(1) })
