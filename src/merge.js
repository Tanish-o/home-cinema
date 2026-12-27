// Decides what happens when the other computer's presets arrive. Rules: nothing of yours is ever overwritten,
// something you deleted never comes back, and an edited version arrives as a separate copy.
export const same = (a, b) => key({ id: '', tuning: a }) === key({ id: '', tuning: b })
/** One exact version of one preset. */
export function key(p) {
  const v = p.tuning.values, s = p.id + '|' + Object.keys(v).sort().map(k => k + '=' + v[k]).join(';') + '|' + (p.tuning.eq ? JSON.stringify(Object.entries(p.tuning.eq).sort(([a], [b]) => a < b ? -1 : 1)) : '') + (p.tuning.mode ? '|' + p.tuning.mode : '')
  let a = 0x811c9dc5, b = 5381
  for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 0x01000193); b = (Math.imul(b, 33) + s.charCodeAt(i)) | 0 }
  return p.id.slice(0, 36) + ':' + (a >>> 0).toString(36) + (b >>> 0).toString(36)
}
export function merge(mine, seenList, theirs, who, newId) {
  const seen = new Set(seenList), out = [...mine], added = []
  mine.forEach(p => seen.add(key(p)))
  const known = id => [...seen].some(k => k.startsWith(id.slice(0, 36) + ':'))
  for (const t of theirs) {
    const k = key(t); if (seen.has(k)) continue
    const had = known(t.id), here = out.find(p => p.id === t.id); seen.add(k)
    if (!had) { const p = { ...t, builtIn: false }; if (!t.note || t.note === 'Saved by you') p.note = `From ${who}`; out.unshift(p); added.push(p); continue }
    const copy = out.find(p => p.from?.id === t.id)
    if (copy && copy.from.key === key({ id: t.id, tuning: copy.tuning })) { copy.tuning = t.tuning; copy.created = t.created; copy.from = { id: t.id, key: k }; seen.add(key(copy)); added.push(copy); continue }
    if (!here) continue
    const p = { ...t, id: newId(), name: `${t.name} (${who})`.slice(0, 60), note: `Changed by ${who}`, builtIn: false, from: { id: t.id, key: k } }
    seen.add(key(p)); out.unshift(p); added.push(p)
  }
  return { presets: out, seen: [...seen].slice(-2000), added }
}
/** What this computer offers. Copies of the other person's edits aren't sent back to them. */
export const offer = presets => presets.filter(p => !p.builtIn && !p.from).map(({ id, name, icon, note, created, tuning }) => ({ id, name, icon, note, created, tuning }))
/** The original presets this computer has never had. Ones that were deleted or changed here are left alone. */
export const firstTime = (mine, seenList, originals) => originals.filter(o => !o.builtIn && !mine.some(p => p.id === o.id) && !seenList.some(k => k.startsWith(o.id.slice(0, 36) + ':')))
