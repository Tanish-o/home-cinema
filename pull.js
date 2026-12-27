// Gets the latest changes and rebuilds the Mac app: npm run pull
const { execSync } = require('child_process'), path = require('path')
const go = c => execSync(c, { stdio: 'inherit', cwd: __dirname }), ask = c => execSync(c, { cwd: __dirname }).toString().trim()
if (process.platform !== 'darwin') { console.log('This is for the Mac. On Windows the installed app updates itself.'); process.exit(1) }
const here = path.join(__dirname, 'dist/mac-arm64/Home Cinema.app/Contents/MacOS/Home Cinema')
if (ask('ps -axo command').split('\n').some(l => l.startsWith(here))) { console.log('Quit Home Cinema first, then run this again.'); process.exit(1) }
if (ask('git status --porcelain')) { console.log('There are unsent changes in this folder. Send or undo them first, so nothing is lost.'); process.exit(1) }
const before = ask('git rev-parse HEAD'); go('git pull --ff-only')
console.log('\nWhat changed:\n' + (ask(`git log --reverse --format="- %s (%an)" ${before}..HEAD`) || '- Nothing new'))
go('npm ci --no-audit --no-fund --loglevel=error'); go('npm run mac --silent')
console.log(`\nDone. Home Cinema ${JSON.parse(require('fs').readFileSync(path.join(__dirname, 'package.json'))).version} is ready to open.`)
