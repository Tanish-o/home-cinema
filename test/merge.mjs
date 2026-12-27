// The rules for what happens when the other computer's presets arrive.
import { merge, offer, key, firstTime } from '../src/merge.js'
 let bad = 0, n = 0; const ok = (t, c) => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', t) }, id = () => 'NEW' + n++
const P = (i, name, sw) => ({ id: i, name, tuning: { values: { SSLEVSW: sw } } }), go = (m, s, t) => merge(m, s, t, 'Sam', id)
const A = P('aaaaaaaa', 'A', '45'), A2 = P('aaaaaaaa', 'A', '46'), A3 = P('aaaaaaaa', 'A', '47')
let r = go([], [], [A]); ok('new preset arrives', r.presets.length === 1 && r.presets[0].id === A.id)
ok('nothing twice', go(r.presets, r.seen, [A]).added.length === 0)
ok('deleted stays deleted', go([], r.seen, [A]).presets.length === 0); ok('deleted stays deleted after their edit', go([], r.seen, [A2]).presets.length === 0)
let e = go([A], r.seen, [A2]); ok('edit is a separate copy', e.presets.length === 2 && e.presets[0].name === 'A (Sam)' && e.presets[1].tuning.values.SSLEVSW === '45')
ok('copy not sent back', offer(e.presets).length === 1); let f = go(e.presets, e.seen, [A3]); ok('second edit updates that copy', f.presets.length === 2 && f.presets[0].tuning.values.SSLEVSW === '47')
ok('my edit is safe from their old one', go([A2], [key(A)], [A]).presets.length === 1); ok('rename alone changes nothing', go([A], [], [{ ...A, name: 'B' }]).presets[0].name === 'A')
ok('originals arrive once', firstTime([], [], [A]).length === 1 && firstTime([A2], [], [A]).length === 0); ok('a deleted original stays deleted', firstTime([], [key(A)], [A]).length === 0)
process.exit(bad ? 1 : 0)
