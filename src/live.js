/** Reviewing together: where everybody is, what is looked at, what is said. One room per change, live in every browser. */
import { accept, refuse, wants } from './socket.js';
import { token } from './store.js';

const COLORS = ['#7fd0ff', '#ffd166', '#c6a5ff', '#7ef0c0', '#ff9fb8', '#ffb27a', '#a9e34b', '#8fb4ff'], text = (v, n) => typeof v === 'string' ? v.replace(/\s+$/, '').slice(0, n) : '', id = v => typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : null;
export function createLive({ store, allowed, version, now = Date.now }) {
  const rooms = new Map();
  const enter = key => { let r = rooms.get(key); if (!r) { const old = key.startsWith('example:') ? null : store.room(key); r = { key, seen: new Map(old?.seen ?? []), notes: old?.notes ?? [], asks: old?.asks ?? {}, people: new Map(), later: null }; rooms.set(key, r); } return r; };
  const save = r => { if (r.key.startsWith('example:') || r.later) return; r.later = setTimeout(() => { r.later = null; store.keep(r.key, { seen: [...r.seen], notes: r.notes, asks: r.asks }); }, 400); r.later.unref?.(); }, flush = r => { if (!r.later) return; clearTimeout(r.later); r.later = null; store.keep(r.key, { seen: [...r.seen], notes: r.notes, asks: r.asks }); };
  const tell = (r, m, not) => { const s = JSON.stringify(m); for (const p of r.people.values()) if (p !== not) p.line.send(s); }, faces = r => [...r.people.values()].map(({ n, name, color, at }) => ({ n, name, color, at }));

  async function join(req, socket, rest, who, key) {
    if (!wants(req)) return refuse(socket, 400, 'Bad Request'); let ok = false; try { ok = await allowed(who, key); } catch { /* no */ } if (!ok) return refuse(socket, 403, 'Forbidden'); const r = enter(key); if (r.people.size >= 60) return refuse(socket, 503, 'Full');
    const used = new Set([...r.people.values()].map(p => p.color)), me = { n: token(6), name: who.account ? who.name : `Guest ${r.people.size + 1}`, color: COLORS.find(c => !used.has(c)) ?? COLORS[r.people.size % COLORS.length], at: null, line: null, budget: 60, last: now(), who }, person = () => ({ name: me.name, account: who.account });
    me.line = accept(req, socket, rest, { max: 65_536, onMessage: raw => { const t = now(); me.budget = Math.min(80, me.budget + (t - me.last) / 1000 * 20); me.last = t; if ((me.budget -= 1) < 0) return me.line.close(1008); let m; try { m = JSON.parse(raw); } catch { return me.line.close(1003); } hear(r, me, person, m ?? {}); }, onClose: () => { r.people.delete(me.n); tell(r, { t: 'people', people: faces(r) }); if (!r.people.size) { flush(r); rooms.delete(key); } } });
    r.people.set(me.n, me); me.line.send(JSON.stringify({ t: 'room', you: me.n, named: !!who.account, people: faces(r), seen: [...r.seen], notes: r.notes, asks: r.asks })); tell(r, { t: 'people', people: faces(r) }, me);
  }
  function hear(r, me, person, m) {
    if (m.t === 'at') { const to = id(m.at); if (to === me.at) return; me.at = to; tell(r, { t: 'people', people: faces(r) }); }
    else if (m.t === 'name' && !person().account) { const n = text(m.name, 30).trim(); if (n) { me.name = n; tell(r, { t: 'people', people: faces(r) }); } }
    else if (m.t === 'saw' && Array.isArray(m.places)) { const fresh = m.places.slice(0, 400).filter(p => id(p?.print) && !r.seen.has(p.print)); if (!fresh.length || r.seen.size > 5000) return; for (const p of fresh) { r.seen.set(p.print, me.name); if (!r.key.startsWith('example:')) store.record(person(), r.key, version(r.key), 'looked', `${text(p.path, 300)}:${Number(p.line) || 0}`); } tell(r, { t: 'saw', prints: fresh.map(p => p.print), who: me.name }); save(r); }
    else if (m.t === 'say' && m.note) { const n = m.note, note = { id: id(n.id) ?? token(6), print: id(n.print), k: text(n.k, 12), path: text(n.path, 400), line: Number(n.line) || 0, side: n.side === 'LEFT' ? 'LEFT' : 'RIGHT', text: text(n.text, 4000), code: text(n.code, 300), who: me.name, ...(n.sent ? { sent: true } : {}), ...(n.loose ? { loose: true } : {}) }; if (!note.print || !note.text || r.notes.length > 500 || r.notes.some(x => x.id === note.id)) return; r.notes.push(note); tell(r, { t: 'say', note }); save(r); }
    else if (m.t === 'unsay') { const i = r.notes.findIndex(n => n.id === m.id && n.who === me.name); if (i < 0) return; r.notes.splice(i, 1); tell(r, { t: 'unsay', id: m.id }); save(r); }
    else if (m.t === 'sent' && Array.isArray(m.ids)) { const l = r.notes.filter(n => m.ids.includes(n.id) && !n.sent); if (!l.length) return; l.forEach(n => { n.sent = true; }); tell(r, { t: 'sent', ids: l.map(n => n.id) }); save(r); }
    else if (m.t === 'ask' && id(m.print) && Object.keys(r.asks).length < 400) { r.asks[m.print] = { ask: text(m.ask, 400), heat: Math.max(0, Math.min(99, Number(m.heat) || 0)) }; tell(r, { t: 'ask', print: m.print, ...r.asks[m.print] }, me); save(r); }
  }
  const beat = setInterval(() => { for (const r of rooms.values()) for (const p of r.people.values()) { if (now() - p.line.heard > 70_000) p.line.close(1001); else p.line.ping(); } }, 25_000); beat.unref();
  /** Something new to see: every page asks for it again. */
  const news = key => { const r = rooms.get(key); if (r) tell(r, { t: 'new' }); };
  /** These comments are with the author now, so nobody sends them twice. */
  const gone = (key, ids) => { const r = rooms.get(key); if (!r) return; for (const id of ids) { const i = r.notes.findIndex(n => n.id === id); if (i >= 0) { r.notes.splice(i, 1); tell(r, { t: 'unsay', id }); } } save(r); };
  return { join, rooms, news, gone, close() { clearInterval(beat); for (const r of rooms.values()) { flush(r); for (const p of r.people.values()) p.line.close(1001); } } };
}
