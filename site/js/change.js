/** One change under review: where it comes from, its map, and what people already looked at. No screen code in here. */
import { createForge } from '../lib/forge.js';
import { CLOSE, levelOf, read, walk } from '../lib/read.js';
export { levelOf } from '../lib/read.js';
import { lay } from '../lib/land.js';

export { linkOf, parseLink } from '../lib/forge.js';
export const EXAMPLES = { refunds: './maps/refunds.json' };
/** Straight from the browser, for public work. Your own server does the same with a key. */
export async function fromWeb(l) {
  if (!/^(github|gitlab)\.com$/.test(l.host)) throw new Error('That is a private server. Run Relief yourself to read it.');
  const f = createForge(l), c = await f.change(l.repo, l.number); return Object.assign(c, { late: () => f.history(c), said: () => f.said(c), grow: () => f.commits(c), whole: path => f.whole(c, path) });
}

const hash = s => { let a = 0x811c9dc5, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b, 33) ^ c; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
/** From raw data to something you can walk through. */
export function open(raw) {
  const c = { raw, title: raw.title, spot: new Map(), route: [], hills: [] };
  c.build = () => { const own = (o, p) => (o && Object.hasOwn(o, p) ? o[p] : undefined), past = p => own(raw.past, p), scars = p => { const s = own(raw.scars, p); return s ? new Map(Object.entries(s).map(([n, id]) => [+n, (past(p) ?? []).find(r => r.sha === id)]).filter(([, r]) => r)) : null; }; const fresh = raw.files.map(f => ({ ...f, hunks: f.hunks.map(h => ({ ...h, lines: h.lines.map(({ moved, ...l }) => l) })) })); const cover = p => own(raw.cover, p) ?? null; Object.assign(c, read(fresh, { past, scars, cover }));
    c.spots.forEach(s => { s.print = hash(`${s.path}\n${s.lines.filter(l => l.t !== ' ').map(l => l.t + l.text).join('\n')}`); const a = raw.asks?.[s.print]; if (a) scout(s, a); }); name(c.spots); c.spot = new Map(c.spots.map(s => [s.id, s])); c.route = walk(c); c.hills = lay(c); c.quiet = c.chapters.find(x => x.quiet)?.spots ?? []; c.hot = c.route.filter(id => c.spot.get(id).heat >= CLOSE); return c; };
  return c.build();
}
/* ---- what is new since you last looked? ----
 * We keep short marks of the lines you saw, never the lines themselves. A line without a mark is new to you, and a mark without a line is gone. */
const short = t => { let a = 0x811c9dc5; for (let i = 0; i < t.length; i++) a = Math.imul(a ^ t.charCodeAt(i), 16777619); return (a >>> 0).toString(36); }, told = s => s.lines.filter(l => l.t !== ' ' && l.text.trim()).map(l => short(l.t + l.text.trim()));
export function marks(c, only = () => true) { const out = Object.create(null); let n = 0; for (const s of c.spots) { if (!only(s)) continue; const o = (out[s.path] ??= { m: [], p: [] }), m = told(s); if ((n += m.length) > 30_000) return null; o.m.push(...m); o.p.push(s.print); } return out; }
/** Gives every place `news`: 'new' or 'changed', and which of its lines are new to you. `read` are the places you read before; what only moved in its file stays read. */
export function since(c, known, read) {
  const by = new Map(); for (const s of c.spots) { s.news = null; s.freshly = null; (by.get(s.path) ?? by.set(s.path, []).get(s.path)).push(s); } if (!known) return;
  for (const [path, spots] of by) { const k = Object.hasOwn(known, path) ? known[path] : null; if (!k) { spots.forEach(s => { s.news = 'new'; }); continue; }
    const left = new Map(), had = new Set(k.p); k.m.forEach(m => left.set(m, (left.get(m) ?? 0) + 1)); for (const s of spots) { const all = s.lines.filter(l => l.t !== ' ' && l.text.trim()), fresh = new Set(all.filter(l => { const m = short(l.t + l.text.trim()), n = left.get(m) ?? 0; if (n) left.set(m, n - 1); return !n; })); if (fresh.size) { s.news = fresh.size === all.length ? 'new' : 'changed'; s.freshly = s.news === 'changed' ? fresh : null; } }
    const gone = [...left.values()].some(Boolean), cut = spots.filter(s => !had.has(s.print) && !s.news); if (gone) cut.forEach(s => { s.news = 'changed'; }); else if (cut.length && k.p.every(p => read.has(p))) cut.forEach(s => read.add(s.print)); }
}
/** After a new version: put each comment back at its line. A line that changed takes its comment to the nearest place that is new. */
export function settle(c, notes) {
  for (const n of notes) { const s = c.spots.find(s => s.print === n.print); if (s) { delete n.loose; continue; } const here = c.spots.filter(s => s.path === n.path), side = n.side === 'LEFT' ? '-' : null;
    const found = n.code && here.map(s => ({ s, l: s.lines.filter(l => (side ? l.t === '-' : l.t !== '-') && l.text.trim() === n.code.trim()) })).flatMap(({ s, l }) => l.map(l => ({ s, l, far: Math.abs((l.b ?? l.a) - n.line) }))).sort((a, b) => a.far - b.far)[0];
    if (found && !n.sent) { n.print = found.s.print; n.k = `${found.l.t}${found.l.t === '-' ? found.l.a : found.l.b ?? found.l.a}`; n.line = found.l.t === '-' ? found.l.a : found.l.b ?? found.l.a; delete n.loose; continue; }
    const near = here.filter(s => s.news).concat(here).sort((a, b) => !a.news - !b.news || Math.abs(a.line - n.line) - Math.abs(b.line - n.line))[0]; n.loose = true; n.near = near?.print ?? null; }
}
/** Three words instead of a score. A number would look more exact than it is. */
export const LEVELS = { close: 'Read closely', over: 'Look over', skim: 'Skim' };
/** The function or table that most of the changed lines belong to, so that three places in one file have three names. */
const DEF = /(?:^|\s)(?:function\*?|class|interface|enum|def|fn|trait|struct|impl|module|type)\s+([A-Za-z_$][\w$]*)|(?:^|\s)func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)|^(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)|^\s*(?:test|it|describe)\(\s*['"`]([^'"`]{1,48})|^\s*(?:create|alter|drop|update)\s+(?:table\s+)?(?:if (?:not )?exists\s+)?["`]?(\w+)/i;
/** Every place its own name, also when three of them are in one function. */
function name(spots) { const n = new Map(), k = s => `${s.path}\n${s.part}`; spots.forEach(s => { s.part = partOf(s); n.set(k(s), (n.get(k(s)) ?? 0) + 1); }); for (const s of spots) if (s.lines.length && n.get(k(s)) > 1) s.part = s.part ? `${s.part}, line ${s.line}` : `line ${s.line}`; }
const METHOD = /^\s+(?:(?:public|private|protected|static|async|override|readonly|get|set)\s+)*[*#]?([A-Za-z_$][\w$]*)\s*(?:<[^>]*>)?\([^;]*\)?\s*(?::[^;=]+)?\{\s*$/, NOT = /^(if|for|while|switch|catch|function|return|with|else|do|try|await|new|super|constructor)$/;
export function partOf(s) { if (s.part !== undefined) return s.part; if (/^(docs|made|lock|image)$/.test(s.kind) || /\.(json|ya?ml|toml|css|md)$/.test(s.path)) return ''; const named = t => { const m = DEF.exec(t.slice(0, 300)); if (m) return m.slice(1).find(Boolean); const k = METHOD.exec(t.slice(0, 300))?.[1]; return k && !NOT.test(k) ? k : null; }, n = new Map(); let at = named(s.head ?? '') ?? ''; for (const l of s.lines) { at = named(l.text) ?? at; if (at && l.t !== ' ' && l.text.trim()) n.set(at, (n.get(at) ?? 0) + 1); } return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? at; }
/** What an AI adds: a question, and it may make a hill higher. Never lower. */
export function scout(s, { ask, heat }) { s.ask = String(ask ?? '').slice(0, 400); if (heat > s.heat) s.heat = Math.min(99, Math.round(heat)); }
/** How long a person needs for a fair look, in seconds. */
export const fair = s => Math.min(24, 1.5 + (s.add + s.del) * .16);
/** For every spot: at which commit did its lines arrive? Gives, per commit, how much of each spot is there. */
export function growth(c) { const commits = c.raw.commits; if (commits.length < 2) return null; const at = commits.map(k => new Map(k.files.map(f => [f.path, new Set(f.plus)]))), born = new Map(); for (const s of c.spots) { const plus = s.lines.filter(l => l.t === '+' && l.text.trim()), when = plus.map(l => { let n = 0; at.forEach((m, i) => { for (const [p, set] of m) if ((p === s.path || p.endsWith(s.path.split('/').at(-1))) && set.has(l.text)) n = i; }); return n; }); if (!when.length) at.forEach((m, i) => { if (m.has(s.path)) when.push(i); }); born.set(s.id, when.length ? when : [0]); } return commits.map((_, i) => id => { const w = born.get(id); return w.filter(n => n <= i).length / w.length; }); }
