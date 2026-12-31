/**
 * Which lines does no test run? Reads the report your tests already make: LCOV, Cobertura, JaCoCo, Clover, Go, Istanbul, coverage.py and SimpleCov.
 * We only say something about a line when the report does. No report, or not sure which file it means: no claim.
 */
const attr = (t, name) => { const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*"([^"]*)"`).exec(t); return m ? m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&') : null; };
const clean = p => String(p).trim().replaceAll('\\', '/').replace(/^file:\/\//, '').replace(/^(\.\/)+/, '');

/** Report text to a Map: file, then line, then how often it ran. */
export function parseCover(text) {
  const files = new Map(); let now = null; const at = p => { const k = clean(p); return files.get(k) ?? files.set(k, new Map()).get(k); }, ran = (m, line, n) => { line = +line; n = +n; if (m && line > 0 && Number.isFinite(n)) m.set(line, Math.max(m.get(line) ?? 0, n)); };
  const head = text.slice(0, 2000).trimStart();
  if (head[0] === '{') {
    let j; try { j = JSON.parse(text); } catch { return files; }
    if (j.files && typeof j.files === 'object') for (const [p, f] of Object.entries(j.files)) { const m = at(p); f.executed_lines?.forEach(l => ran(m, l, 1)); f.missing_lines?.forEach(l => ran(m, l, 0)); }
    else for (const [p, f] of Object.entries(j)) { if (f?.statementMap && f.s) { const m = at(f.path ?? p); for (const [k, s] of Object.entries(f.statementMap)) ran(m, s?.start?.line, f.s[k]); } else if (f?.coverage) for (const [q, r] of Object.entries(f.coverage)) { const m = at(q); (Array.isArray(r) ? r : r?.lines ?? []).forEach((n, i) => n !== null && ran(m, i + 1, n)); } }
  } else if (head[0] === '<') {
    let pack = ''; for (const [, tag, a] of text.matchAll(/<(package|class|sourcefile|file|line)\b([^>]*)>/g)) {
      if (tag === 'package') pack = attr(a, 'name') ?? ''; else if (tag === 'class') { const f = attr(a, 'filename'); if (f) now = at(f); } else if (tag === 'sourcefile') now = at(`${pack}/${attr(a, 'name')}`); else if (tag === 'file') now = at(attr(a, 'path') ?? attr(a, 'name') ?? '');
      else if (now) { const nr = attr(a, 'nr'); if (nr) ran(now, nr, attr(a, 'ci')); else ran(now, attr(a, 'number') ?? attr(a, 'num'), attr(a, 'hits') ?? attr(a, 'count')); }
    }
  } else for (const l of text.split('\n')) {
    if (l.startsWith('SF:')) now = at(l.slice(3)); else if (l.startsWith('DA:')) { const [n, k] = l.slice(3).split(','); ran(now, n, k); } else if (l.startsWith('end_of_record')) now = null;
    else { const m = /^(.+\.go):(\d+)\.\d+,(\d+)\.\d+ \d+ (\d+)\s*$/.exec(l); if (m && m[3] - m[2] < 5000) { const f = at(m[1]); for (let n = +m[2]; n <= +m[3]; n++) ran(f, n, m[4]); } }
  }
  files.delete(''); return files;
}
/** The file in the report that is this file. Two that fit equally well is not good enough. */
export function fileIn(report, path) {
  if (report.has(path)) return report.get(path); const fit = [];
  for (const f of report.keys()) if (f.endsWith(`/${path}`)) fit.push([path.length, f]); else if (path.endsWith(`/${f}`)) fit.push([f.length, f]);
  fit.sort((a, b) => b[0] - a[0]); return fit.length && fit[0][0] !== fit[1]?.[0] ? report.get(fit[0][1]) : null;
}
/** Only what the map needs: of every new line, did a test run it? */
export function coverOf(report, files, trust = () => true) {
  const out = {}; for (const f of files) { const plus = f.hunks.flatMap(h => h.lines).filter(l => l.t === '+' && /\w/.test(l.text)), m = plus.length ? fileIn(report, f.path) : null; if (!m || !trust(f)) continue; const miss = [], hit = []; for (const l of plus) { const n = m.get(l.b); if (n === 0) miss.push(l.b); else if (n > 0) hit.push(l.b); } if (miss.length || hit.length) out[f.path] = { miss, hit }; }
  return out;
}
/** Small enough to keep: { "src/a.js": ["1-4,9", "5-8"] }, first what ran, then what did not. */
export function pack(report) {
  const short = l => { const out = []; let a = null, b = null; for (const n of l.sort((x, y) => x - y)) { if (b !== null && n === b + 1) { b = n; continue; } if (a) out.push(a === b ? `${a}` : `${a}-${b}`); a = b = n; } if (a) out.push(a === b ? `${a}` : `${a}-${b}`); return out.join(','); };
  return Object.fromEntries([...report].map(([p, m]) => [p, [short([...m].filter(([, n]) => n > 0).map(([l]) => l)), short([...m].filter(([, n]) => n === 0).map(([l]) => l))]]));
}
export function unpack(o) {
  const long = (m, t, n) => { if (t) for (const p of t.split(',')) { const [a, b = a] = p.split('-').map(Number); for (let i = a; i <= b; i++) m.set(i, n); } };
  return new Map(Object.entries(o).map(([p, [ran, not]]) => { const m = new Map(); long(m, ran, 1); long(m, not, 0); return [p, m]; }));
}
