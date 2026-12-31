/** One change under review: where it comes from, its map, and what people already looked at. No screen code in here. */
import { createForge } from '../lib/forge.js';
import { read } from '../lib/read.js';
import { lay } from '../lib/land.js';

export { linkOf, parseLink } from '../lib/forge.js';
export const EXAMPLES = { refunds: './maps/refunds.json' };
/** Straight from the browser, for public work. Your own server does the same with a key. */
export async function fromWeb(l) {
  if (!/^(github|gitlab)\.com$/.test(l.host)) throw new Error('That is a private server. Run Relief yourself to read it.');
  const f = createForge(l), c = await f.change(l.repo, l.number); return Object.assign(c, { late: () => f.history(c), grow: () => f.commits(c), whole: path => f.whole(c, path) });
}

const hash = s => { let a = 0x811c9dc5, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b, 33) ^ c; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
/** From raw data to something you can walk through. */
export function open(raw) {
  const c = { raw, title: raw.title, spot: new Map(), route: [], hills: [] };
  c.build = () => { const past = p => raw.past?.[p], scars = p => { const s = raw.scars?.[p]; return s ? new Map(Object.entries(s).map(([n, id]) => [+n, (raw.past?.[p] ?? []).find(r => r.sha === id)]).filter(([, r]) => r)) : null; }; const fresh = raw.files.map(f => ({ ...f, hunks: f.hunks.map(h => ({ ...h, lines: h.lines.map(({ moved, ...l }) => l) })) })); Object.assign(c, read(fresh, { past, scars }));
    c.spots.forEach(s => { s.print = hash(`${s.path}\n${s.lines.filter(l => l.t !== ' ').map(l => l.t + l.text).join('\n')}`); const a = raw.asks?.[s.print]; if (a) scout(s, a); }); c.spot = new Map(c.spots.map(s => [s.id, s])); c.route = c.chapters.flatMap(x => x.spots); c.hills = lay(c); c.quiet = c.chapters.find(x => x.quiet)?.spots ?? []; c.hot = c.route.filter(id => c.spot.get(id).heat >= 45); return c; };
  return c.build();
}
/** Three words instead of a score. A number would look more exact than it is. */
export const LEVELS = { close: 'Read closely', over: 'Look over', skim: 'Skim' };
export const levelOf = s => s.heat >= 45 ? 'close' : s.heat >= 15 && !s.quiet ? 'over' : 'skim';
/** The function or table that most of the changed lines belong to, so that three places in one file have three names. */
const DEF = /(?:^|\s)(?:function\*?|class|interface|enum|def|fn|trait|struct|impl|module|type)\s+([A-Za-z_$][\w$]*)|(?:^|\s)func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)|^(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)|^\s*(?:test|it|describe)\(\s*['"`]([^'"`]{1,48})|^\s*(?:create|alter|drop|update)\s+(?:table\s+)?(?:if (?:not )?exists\s+)?["`]?(\w+)/i;
export function partOf(s) { if (/^(docs|made|lock|image)$/.test(s.kind) || /\.(json|ya?ml|toml|css|md)$/.test(s.path)) return ''; const named = t => { const m = DEF.exec(t.slice(0, 300)); return m ? m.slice(1).find(Boolean) : null; }, n = new Map(); let at = named(s.head ?? '') ?? ''; for (const l of s.lines) { at = named(l.text) ?? at; if (at && l.t !== ' ' && l.text.trim()) n.set(at, (n.get(at) ?? 0) + 1); } return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? at; }
/** What an AI adds: a question, and it may make a hill higher. Never lower. */
export function scout(s, { ask, heat }) { s.ask = String(ask ?? '').slice(0, 400); if (heat > s.heat) s.heat = Math.min(99, Math.round(heat)); }
/** How long a person needs for a fair look, in seconds. */
export const fair = s => Math.min(24, 1.5 + (s.add + s.del) * .16);
/** For every spot: at which commit did its lines arrive? Gives, per commit, how much of each spot is there. */
export function growth(c) { const commits = c.raw.commits; if (commits.length < 2) return null; const at = commits.map(k => new Map(k.files.map(f => [f.path, new Set(f.plus)]))), born = new Map(); for (const s of c.spots) { const plus = s.lines.filter(l => l.t === '+' && l.text.trim()), when = plus.map(l => { let n = 0; at.forEach((m, i) => { for (const [p, set] of m) if ((p === s.path || p.endsWith(s.path.split('/').at(-1))) && set.has(l.text)) n = i; }); return n; }); if (!when.length) at.forEach((m, i) => { if (m.has(s.path)) when.push(i); }); born.set(s.id, when.length ? when : [0]); } return commits.map((_, i) => id => { const w = born.get(id); return w.filter(n => n <= i).length / w.length; }); }
