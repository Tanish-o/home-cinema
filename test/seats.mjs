// The sums behind the Seats screen.
import { balance, seatsAt, micAt } from '../src/seats.js'
let bad = 0; const ok = (t, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', t, c ? '' : x) }
const d = { FL: 3, FR: 3, C: 2.7, SL: 2.5, SR: 2.5, FHL: 3.6, FHR: 3.6, TRL: 2.4, TRR: 2.4 }, speakers = Object.entries(d).map(([id, distance]) => ({ id, distance }))
const seats = seatsAt(0.9, 'M'), go = (pick, more) => balance({ speakers, seats, listeners: pick.map(i => seats[i]), ...more }), zero = o => Object.values(o).every(v => Math.abs(v) < 0.001), pairs = [['FL', 'FR'], ['SL', 'SR'], ['FHL', 'FHR'], ['TRL', 'TRR']]
ok('seats are evenly spaced around the middle', seats.map(v => v.toFixed(2)).join() === '-1.35,-0.45,0.45,1.35'); ok('a microphone at seat 2 makes that the main seat', Math.abs(seatsAt(0.9, 1)[1]) < 1e-9 && Math.abs(micAt(0.9, 1) + 0.45) < 1e-9)
let r = go([]); ok('nobody chosen changes nothing', zero(r.level) && zero(r.metres), r)
r = go([0]); ok('left seat: near speakers softer, far ones louder', r.level.SL < 0 && r.level.SR > 0 && r.level.FL < 0 && r.level.TRL < 0 && r.level.TRR > 0, r.level); ok('left seat: near speakers wait for the far ones', r.metres.SL < 0 && r.metres.SR > 0, r.metres)
ok('voices are left alone', [[0], [1], [0, 1], [0, 1, 2, 3]].every(p => go(p).level.C === 0 && Math.abs(go(p).metres.C) < 0.001)); ok('one person gets a well balanced seat', [0, 1, 2, 3].every(i => go([i]).after[i] <= 0.5 && go([i]).after[i] < go([i]).before[i]))
const m = go([3]); ok('right seat mirrors the left', pairs.every(([a, b]) => m.level[a] === r.level[b] && m.level[b] === r.level[a]), [r.level, m.level])
r = go([0, 1, 2, 3]); ok('everyone: left and right stay equal', pairs.every(([a, b]) => r.level[a] === r.level[b]), r.level); ok('everyone: the worst seat gets no worse', Math.max(...r.after) <= Math.max(...r.before) + 0.05, r); ok('everyone: nothing extreme', Object.values(r.level).every(v => Math.abs(v) <= 2), r.level)
r = go([0, 1]); ok('two on the left: both ends of the pair improve on the worst', Math.max(r.after[0], r.after[1]) < Math.max(r.before[0], r.before[1]), r)
r = go([], { height: 3 }); ok('height effects move only the high speakers', ['FHL', 'FHR', 'TRL', 'TRR'].every(k => r.level[k] === 3) && ['FL', 'FR', 'C', 'SL', 'SR'].every(k => r.level[k] === 0), r.level)
r = go([], { front: 4 }); ok('front to back', r.level.SL === 2 && r.level.FL === -2 && r.level.C === 0 && r.level.TRL === 0, r.level)
ok('never more than 6 dB', Object.values(go([0], { height: 6, front: -6 }).level).every(v => Math.abs(v) <= 6)); ok('strange distances are ignored', Object.values(balance({ speakers: speakers.map(s => ({ ...s, distance: NaN })), seats, listeners: [seats[0]] }).level).every(Number.isFinite))
process.exit(bad ? 1 : 0)
