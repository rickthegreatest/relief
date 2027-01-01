/** Everything the map needs, straight from a git folder. Reads only; never touches your files or your branch. */
import { execFile } from 'node:child_process'; import { createHash } from 'node:crypto'; import { lstat, readFile } from 'node:fs/promises'; import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { coverOf, parseCover } from '../site/lib/cover.js';
import { parseDiff } from '../site/lib/diff.js';
import { kindOf } from '../site/lib/read.js';
import { plain, repair } from '../site/lib/fix.js';
const exec = promisify(execFile);
/* a file name or branch can never become an option, and a repository's own settings can never start a program */
const SAFE = ['-c', 'core.fsmonitor=false', '-c', 'diff.external=', '-c', 'core.quotepath=off', '-c', 'core.hooksPath=/dev/null'];
export const git = (dir, ...a) => exec('git', ['-C', dir, ...SAFE, ...a], { maxBuffer: 3e8, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' } }).then(r => r.stdout);
const quiet = p => p.then(s => s.trim(), () => '');
const pool = async (list, n, f) => { let i = 0; await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) await f(list[i++]); })); };
const sha = async (dir, ref) => { if (!ref || ref.startsWith('-')) throw new Error(`No branch called ${ref}`); return (await git(dir, 'rev-parse', '--verify', '--quiet', '--end-of-options', `${ref}^{commit}`).catch(() => { throw new Error(`No branch called ${ref}`); })).trim(); };

/** The branch this one started from. */
export async function mainBranch(dir) { const h = await quiet(git(dir, 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD')); for (const b of [h, 'origin/main', 'origin/master', 'main', 'master', 'develop'].filter(Boolean)) if (await quiet(git(dir, 'rev-parse', '--verify', '--quiet', b))) return b; throw new Error('Which branch should I compare with? Say so: well-spotted main'); }

/** What was repaired in these files, and which of today's lines are such repairs. `spots` limits the work to files that matter. */
export async function history(dir, base, files, { incidents, most = 40 } = {}) {
  const past = {}, scars = {}, list = files.filter(f => f.status !== 'added' && kindOf(f.old ?? f.path) === 'code' && f.hunks.length).sort((a, b) => b.hunks.length - a.hunks.length).slice(0, most);
  await pool(list, 4, async f => { const p = f.old ?? f.path;
    const log = await quiet(git(dir, 'log', '--no-merges', '-n', '300', '--format=%H%x09%ct%x09%s', base, '--', p)), known = new Map(); past[p] = [];
    for (const l of log.split('\n')) { const [h, t, ...s] = l.split('\t'), title = s.join('\t'), k = repair(title, incidents); if (k) { const r = { sha: h.slice(0, 10), when: +t, title: plain(title), loud: k === 'incident' }; known.set(h, r); past[p].push(r); } } if (!past[p].length) { delete past[p]; return; }
    const ranges = f.hunks.filter(h => h.lines.some(l => l.a)).flatMap(h => { const a = h.lines.filter(l => l.a).map(l => l.a); return ['-L', `${a[0]},${a.at(-1)}`]; }); if (!ranges.length) return;
    const out = await quiet(git(dir, 'blame', '--no-textconv', '--porcelain', ...ranges, base, '--', p)), mine = {}; for (const l of out.split('\n')) { const m = /^([0-9a-f]{40}) \d+ (\d+)/.exec(l); if (m && known.has(m[1])) mine[m[2]] = known.get(m[1]).sha; } if (Object.keys(mine).length) scars[p] = mine; past[p] = past[p].slice(0, 30); });
  return { past, scars };
}
/** Who uses the names that this change touches, outside the change itself. */
export async function uses(dir, head, files, names) {
  const inside = new Set(files.map(f => f.path)), out = []; await pool(names.slice(0, 40), 4, async n => { if (!/^\w{4,}$/.test(n)) return; const s = await quiet(git(dir, 'grep', '-n', '-w', '-I', '--full-name', '-m', '3', '-F', '-e', n, head)); const hits = []; for (const l of s.split('\n')) { const m = /^[^:]+:([^:]+):(\d+):(.*)$/.exec(l); if (m && !inside.has(m[1]) && !/^(docs|made|lock|image)$/.test(kindOf(m[1])) && !/^\s*(\/\/|#|\*)/.test(m[3])) hits.push({ name: n, path: m[1], line: +m[2], text: m[3].trim().slice(0, 140) }); } if (hits.length && hits.length < 60) out.push(...hits.slice(0, 12)); }); return out.slice(0, 160);
}
async function reach(dir, base, head) {
  const top = (await git(dir, 'rev-parse', '--show-toplevel').catch(() => { throw new Error('This is not a git folder. Go to one, or give a link to a pull request.'); })).trim(); base ??= await mainBranch(top); const tip = await sha(top, head ?? 'HEAD'), from = await sha(top, base), start = await quiet(git(top, 'merge-base', from, tip)) || from, dirty = !head && !!(await quiet(git(top, 'status', '--porcelain', '--untracked-files=no'))); return { top, tip, start, dirty };
}
/** One changed file as it is now, all of it. Git tells it, so a link in the project can never lead us to another file. */
export async function whole(dir, path, { base, head } = {}) { const { top, tip, start, dirty } = await reach(dir, base, head), t = await git(top, '--literal-pathspecs', 'diff', '--no-ext-diff', '--no-textconv', '--no-color', '--no-renames', '-U1000000', start, ...(dirty ? [] : [tip]), '--', path), f = parseDiff(t)[0]; return f ? f.hunks.flatMap(h => h.lines).filter(l => l.t !== '-').map(l => l.text).slice(0, 20_000) : []; }
/** Files that git does not know yet. An AI that just wrote them rarely adds them, and nobody has seen them. */
const MANY = 400, strangers = async top => (await quiet(git(top, 'ls-files', '--others', '--exclude-standard', '-z'))).split('\0').filter(Boolean);
async function unsaved(top) {
  const list = await strangers(top), out = [];
  await pool(list.slice(0, MANY), 8, async path => {
    const at = join(top, path), is = await lstat(at).catch(() => null); if (!is?.isFile()) return; const f = { path, old: path, status: 'added', hunks: [] }; out.push(f); if (is.size > 1e6) { f.cut = true; f.changes = 1; return; }
    const data = await readFile(at).catch(() => null); if (!data) { out.pop(); return; } if (data.subarray(0, 8000).includes(0)) { f.binary = true; return; } const l = data.toString('utf8').split('\n'); if (l.at(-1) === '') l.pop(); if (l.length) f.hunks = [{ head: '', lines: l.map((text, i) => ({ t: '+', text: text.replace(/\r$/, ''), b: i + 1 })) }];
  }); return { files: out.sort((a, b) => (a.path < b.path ? -1 : 1)), more: Math.max(0, list.length - MANY) };
}
/** A short mark for how this folder looks now. Another mark means there is something new to see. */
export async function mark(dir, { base } = {}) {
  const { top, start } = await reach(dir, base), h = createHash('sha256'); h.update(start).update(await git(top, 'diff', '--no-ext-diff', '--no-textconv', '--no-color', start, '--')); for (const p of (await strangers(top)).slice(0, MANY)) { const s = await lstat(join(top, p)).catch(() => null); h.update(`${p}\0${s?.size}\0${s?.mtimeMs}\0`); } return h.digest('base64url').slice(0, 16);
}

/** The places where tests leave their report, next to the project and next to each package in it. */
const REPORTS = ['coverage/lcov.info', 'lcov.info', 'coverage.lcov', 'coverage/coverage-final.json', 'coverage/cobertura-coverage.xml', 'coverage.xml', 'cobertura.xml', 'coverage/coverage.xml', 'coverage.json', 'coverage/clover.xml', 'clover.xml', 'build/logs/clover.xml', 'coverage/.resultset.json', 'coverage.out', 'cover.out', 'c.out', 'target/site/jacoco/jacoco.xml', 'build/reports/jacoco/test/jacocoTestReport.xml', 'target/llvm-cov/lcov.info'];
/** What the tests ran. Only for files that did not change since the report was made: an old report says things about lines that moved. */
export async function tested(top, files, given) {
  const code = files.filter(f => kindOf(f.path) === 'code' && f.hunks.length), dirs = new Set(['']), out = {}; for (const f of code) for (let d = dirname(f.path); d !== '.'; d = dirname(d)) dirs.add(`${d}/`);
  const list = given ? [given] : [...dirs].slice(0, 300).flatMap(d => REPORTS.map(r => join(top, d + r)));
  await pool(list, 8, async at => {
    const is = await lstat(at).catch(() => null); if (given && !is?.isFile()) throw new Error(`Cannot read ${given}`); if (!is?.isFile() || is.size > 80e6) return; const report = parseCover(await readFile(at, 'utf8')); if (given && !report.size) throw new Error(`${given} is not a test report Well Spotted can read. Try LCOV or Cobertura.`);
    const same = new Set(); await pool(code, 8, async f => { const p = join(top, f.path), s = await lstat(p).catch(() => null); if (!s?.isFile() || s.size > 4e6 || s.mtimeMs > is.mtimeMs + 1000 && !given) return; const now = (await readFile(p, 'utf8').catch(() => '')).split('\n'); if (f.hunks.every(h => h.lines.every(l => l.t !== '+' || (now[l.b - 1] ?? '').replace(/\r$/, '') === l.text))) same.add(f); });
    for (const [p, c] of Object.entries(coverOf(report, code, f => same.has(f)))) { const o = out[p]; if (!o) { out[p] = c; continue; } const hit = new Set([...o.hit, ...c.hit]); out[p] = { hit: [...hit], miss: [...new Set([...o.miss, ...c.miss])].filter(n => !hit.has(n)) }; }
  }); return out;
}
/** The change from the moment two branches parted. Without `head`: this folder as it is now, saved or not. */
export async function fromFolder(dir, { base, head, incidents, coverage } = {}) {
  const { top, tip, start, dirty } = await reach(dir, base, head); base ??= await mainBranch(top);
  const text = await git(top, 'diff', '--no-ext-diff', '--no-textconv', '--no-color', '-M', start, ...(dirty ? [] : [tip]), '--'), files = parseDiff(text), fresh = head ? null : await unsaved(top); if (fresh) files.push(...fresh.files); const branch = head ?? (await quiet(git(top, 'rev-parse', '--abbrev-ref', 'HEAD')));
  const log = (await quiet(git(top, 'log', '--no-merges', '--reverse', '-n', '60', '--format=%H%x1f%ct%x1f%an%x1f%s%x1f%b%x1e', `${start}..${tip}`))).split('\x1e').map(s => s.trim()).filter(Boolean), commits = []; for (const c of log) { const [h, t, who, title, body = ''] = c.split('\x1f'); commits.push({ sha: h.slice(0, 10), when: +t, who, agent: agentOf(who, body), title, body: body.replace(/^([\w-]+-by|Claude-Session|Change-Id):.*$/gim, '').trim().slice(0, 6000), files: parseDiff(await git(top, 'show', '--format=', '--no-ext-diff', '--no-textconv', '--no-color', '-M', h)).map(slim) }); }
  const names = [...new Set(files.flatMap(f => f.hunks.flatMap(h => h.lines.filter(l => l.t !== ' ').flatMap(l => [...l.text.matchAll(/(?:function|class|interface|type|def|func|fn|const)\s+([A-Za-z_]\w{3,})/g)].map(m => m[1])).concat(/(?:function|class|def|func|fn)\s+([A-Za-z_]\w{3,})/.exec(h.head)?.[1] ?? []))))];
  const [h, outside, cover] = await Promise.all([history(top, start, files, { incidents }), uses(top, tip, files, names), head ? {} : tested(top, files, coverage)]);
  return { title: commits.length === 1 && !dirty && !fresh?.files.length ? commits[0].title : human(branch), body: commits.length === 1 ? commits[0].body : '', cover, more: fresh?.more ?? 0, repo: top.split('/').at(-1), branch, base, head: tip.slice(0, 10), url: null, files, commits, outside, ...h };
}
export const slim = f => ({ path: f.path, plus: f.hunks.flatMap(h => h.lines.filter(l => l.t === '+' && l.text.trim()).map(l => l.text)) });
/** Which machine helped to write this commit, by its own account. */
export const agentOf = (who, body = '') => { const m = /co-authored-by:\s*(claude|copilot|cursor|codex|devin|gemini|aider|opencode|amp|jules)\b/i.exec(body) ?? /^(claude|copilot|cursor\s?agent|codex|devin|gemini|jules|google-labs-jules|copilot-swe-agent)\b/i.exec(who) ?? /generated with \[?(claude code|codex|cursor|opencode)/i.exec(body); if (m) { const n = m[1].split(/[\s-]/)[0]; return n === 'opencode' ? n : n[0].toUpperCase() + n.slice(1).toLowerCase(); } return /\[bot\]$/.test(who) ? who.replace('[bot]', '') : null; };
const human = b => { const s = b.split('/').at(-1).replace(/[-_]+/g, ' ').trim(); return s ? s[0].toUpperCase() + s.slice(1) : b; };
