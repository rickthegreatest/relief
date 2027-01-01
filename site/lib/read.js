/**
 * Reads a change and says where a human should look, and why. No AI, no network: the same change always gives the same map.
 * A `spot` is one piece of change you can take in at a glance. `heat` runs from 0 (skip it) to 100 (stop and think).
 */
const KIND = [
  ['lock', /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|cargo\.lock|poetry\.lock|uv\.lock|go\.sum|composer\.lock|gemfile\.lock|packages\.lock\.json|.*\.lock)$/i], ['made', /(^|\/)(dist|build|vendor|node_modules|generated|__generated__|__snapshots__)\/|\.(min\.(js|css)|map|snap|pb\.go|g\.dart)$|_pb2?\.(py|js|ts)$|\.generated\./i],
  ['test', /(^|\/)(tests?|specs?|__tests__|e2e|cypress|testdata|fixtures)\/|[._-](test|spec)\.[a-z]+$|(^|\/)test_[^/]+$|(Test|Tests|Spec)\.[a-z]+$/], ['flow', /(^|\/)(\.github\/workflows|\.circleci|\.buildkite)\/|(^|\/)(\.gitlab-ci\.yml|Jenkinsfile|Dockerfile[^/]*|docker-compose[^/]*|.*\.tf|azure-pipelines\.yml)$/i],
  ['data', /(^|\/)(migrations?|migrate|schema)\/|\.(sql|prisma)$/i], ['docs', /\.(md|mdx|rst|txt|adoc)$|(^|\/)(docs?|LICENSE|CHANGELOG)(\/|$)/i], ['image', /\.(png|jpe?g|gif|svg|webp|avif|ico|woff2?|ttf|mp4|pdf|lottie)$/i], ['style', /\.(css|scss|sass|less|styl)$/i], ['packages', /(^|\/)(package\.json|pyproject\.toml|requirements[^/]*\.txt|Cargo\.toml|go\.mod|Gemfile|pom\.xml|build\.gradle(\.kts)?|composer\.json|.*\.csproj)$/], ['settings', /\.(ya?ml|toml|ini|env[^/]*|json|jsonc|properties|conf)$/i],
];
/** Something that looks like a key or a password. An AI never gets to see such a line. */
export const SECRET = /(api[_-]?key|secret|token|passwd|password)["']?\s*[:=]\s*["'][A-Za-z0-9_\-/+=]{16,}["']|-----BEGIN [A-Z ]*PRIVATE KEY|\b(AKIA|ghp_|gho_|sk_live_|xox[bp]-)[A-Za-z0-9]{8,}/i;
export const kindOf = p => KIND.find(([, r]) => r.test(p))?.[0] ?? 'code';

/* [what it is, points, what we say, where it counts: + added, - removed, * both, pattern] */
const SIGNS = [
  ['money', 12, 'Touches money', '*', /\b\w*(refund|charge|payout|payment|invoice|price|amount|currency|balance|discount|vat|tax(es)?|checkout|payback)\w*\b/i],
  ['access', 24, 'Changes who may do what', '*', /\b\w*(authoriz|authenticat|permission|isadmin|is_admin|requirestaff|requireuser|requirelogin|require_login|current_user|access_?control|role(s|_id)?\b|session|jwt|oauth|password|cors|csrf|acl\b|sudo)\w*/i],
  ['secret', 42, 'Looks like a secret', '+', SECRET],
  /* `/x/.exec(text)` only searches, and in Rust `tokio::spawn(` only does two things at once, so what stands before the word matters */
  ['run', 30, 'Runs text as code', '+', /(?<![\w$.:>])(eval|exec)\s*\(|\bnew Function\s*\(|\bshell\s*[=:]\s*[Tt]rue\b|\bpickle\.loads?\(|\byaml\.(unsafe_)?load\(|\bunserialize\(|\bMarshal\.load\b/],
  ['program', 20, 'Starts another program', '+', /(?<![\w$.:>])(execFile|execSync|execFileSync|spawn|spawnSync|popen|system|shell_exec|proc_open)\s*\(|\bsubprocess\.\w+\(|\bos\.(system|popen|exec\w+)\(|\bexec\.Command(Context)?\(|\bCommand::new\(|\bProcessBuilder\(|\bchild_process\.\w+\(/],
  ['page', 24, 'Puts raw text into a page', '+', /innerHTML|dangerouslySetInnerHTML|v-html|document\.write|\|\s*safe\b|html_safe|`\s*<[a-z][^`]*\$\{/],
  ['query', 26, 'Builds a query from text', '+', /^(?!.*\w`\s*(select|insert|update|delete)).*\b(select\s.+\sfrom|insert\s+into|update\s+\w+\s+set|delete\s+from)\b[^;]*(\$\{|["']\s*\+|["']\s*%\s|\.format\(|#\{)/i],
  ['lose', 32, 'Throws data away', '+', /\b(drop\s+(table|column|index|constraint|not\s+null)|truncate\s|delete\s+from|rm\s+-rf|unlink|rmSync|deleteMany|destroy_all|disable\s+trigger)\b/i],
  ['rows', 24, 'Changes rows that already exist', '+', /^\s*update\s+\w+\s+set\b(?!.*\$\{)/i],
  ['data', 14, 'Changes stored data', '+', /\b(alter\s+table|create\s+(table|unique|index)|update\s+\w+\s+set|insert\s+into|add\s+column|savepoint|begin\s+transaction)\b/i],
  ['twice', 18, 'Timing matters here', '*', /\b(Promise\.(all|race|allSettled)|setTimeout|setInterval|mutex|semaphore|lock\(|unlock|atomic|goroutine|go func|threading|concurren\w*|idempoten\w*|retry|retries|race|debounce|once\b)/i],
  ['hidden', 28, 'May hide an error', '+', /catch\s*(\([^)]*\))?\s*\{\s*(\/\/.*|\/\*.*\*\/)?\s*\}|except[^:]*:\s*(pass|continue)?\s*$|@ts-(ignore|nocheck)|eslint-disable|noqa|nosec|#\[allow|@SuppressWarnings|\|\|\s*true\b|\.catch\(\s*\(\)\s*=>|rescue\s*(nil|=>)?$|--no-verify/],
  ['outside', 12, 'Talks to the outside', '+', /\b(fetch|axios|requests\.(get|post)|http\.(get|post|request)|urlopen|HttpClient|WebSocket|sendMail|send_mail|webhook)\b/i],
  ['agent', 24, 'Tells an AI what it may do', '+', /\b(system_?prompt|prompt\b|tool_choice|allowed_?tools|bypassPermissions|dangerously|auto_?approve|autoApprove|messages\.create|chat\.completions)/i],
  ['power', 26, 'Gives a machine more power', '+', /permissions:\s*write-all|contents:\s*write|id-token:\s*write|privileged:\s*true|pull_request_target|--privileged|USER root|0\.0\.0\.0\/0|"\*"\s*$|Action:\s*["']?\*/],
];
const CHECK = /\b(if|unless|assert|ensure|validate|verify|guard|require[A-Z]\w*|require_\w+|check\w*|throw|raise|abort|must\w*|authorize|forbid|deny)\b/, TEST = /(?:^|\s)(?:test|it|describe|scenario)(?:\.\w+)?\s*\(\s*(['"`])(.+?)\1|def (test_\w+)|func (Test\w+)|fn (test_\w+)/, NUMBERS = /\b\d[\d_]*(\.\d+)?\b|\b(true|false|True|False)\b|[<>]=?|[!=]==?/g;
const DEF = /(?:(?:^|[\s(])(?:function\*?|class|interface|type|enum|struct|trait|def|func|fn|module|table)|^(?:export\s+)?(?:const|let|var|val))\s+(?:if not exists\s+)?["'`]?([A-Za-z_]\w{2,})/gi, WORD = /[A-Za-z_]\w{3,}/g, COMMENT = /^\s*(\/\/|#(?!\[|include|define)|\*|\/\*|--\s|<!--)/, IMPORT = /^\s*(import\b|from\s+\S+\s+import|(const|let|var)\s+.+=\s*require\(|use\s+[\w:\\]+|using\s+[\w.]+;|#include|export\s+(\*|\{[^}]*\})\s+from)/;
/* a map that says "skim this" is a good place to hide something, so these two count everywhere, also in files made by a machine */
const UNSEEN = /[\u202A-\u202E\u2066-\u2069\u200B\u2060]|[^\s]\uFEFF|[\u{E0001}-\u{E007F}]/u, ELSEWHERE = /(?:resolved"?:?\s*"?|url\s*=\s*"|tarball:\s*|source\s*=\s*"(?:registry|git)\+)(?:git\+)?(?:https?|ssh|git):\/\/(?:[^@/"\s]+@)?([^/"\s]+)/, USUAL = /:\/\/(registry\.npmjs\.org|registry\.yarnpkg\.com|npm\.pkg\.github\.com|files\.pythonhosted\.org|pypi\.org|github\.com\/rust-lang\/crates\.io-index|index\.crates\.io|repo\.packagist\.org|api\.github\.com\/repos)\b/;
/* branches, loops, waiting, falling back: every one is a way it can go wrong */
const TURN = /\b(if|else if|elif|elsif|unless|for|while|loop|switch|case|when|match|catch|except|rescue|await|select|goto|defer)\b|\?\.|\?[;)]|&&|\|\||\?\?|\s\?\s|\[[^\]'"]*[-+][^\]]*\]|\breturn (nil|null|None|undefined)\b/;
/** From here on it says: read this closely. Chosen on old projects, see docs/proof.md. */
export const CLOSE = 30, OVER = 15;
export const levelOf = s => s.quiet || s.heat < OVER ? 'skim' : s.heat >= CLOSE ? 'close' : 'over';
/** The way through a change: what needs you most comes first. What is equally high stays in reading order. The exam in proof/ walks the same way. */
export function walk(map) { const at = new Map(map.spots.map(s => [s.id, s])), step = { close: 0, over: 1, skim: 2 }; return map.chapters.flatMap(c => c.spots).sort((a, b) => step[levelOf(at.get(a))] - step[levelOf(at.get(b))] || at.get(b).heat - at.get(a).heat); }
/**
 * How much each thing counts in code. Learned from old changes that later needed a fix, and tried on projects that were kept apart (docs/proof.md).
 * Twice as long is not twice as risky, so `size`, `turns` (if, loops, waiting) and `calls` count less and less. `deep` counts per step inwards.
 */
export const W = { base: -4, size: 7.7, turns: 2.2, calls: 4.3, deep: 3.8, past: 3.2, example: -7.5, signs: .35 };
const CALL = /\w\s*\(/g, more = Math.log1p, inwards = t => Math.min(6, /^\s*/.exec(t)[0].replace(/\t/g, '    ').length / 4), EXAMPLE = /(^|\/)(examples?|demos?|bench\w*|scripts?|docs?)\//i;
/** One line of this can do harm, so it always gets a close look, however short it is. */
const GRAVE = /^(secret|lose|run|query|page|power|undo)$/;
const tight = s => s.replace(/\s+/g, ''), human = s => { s = s.replace(/\.[a-z0-9]+$/i, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_\-./]+/g, ' ').trim().toLowerCase(); return s && s[0].toUpperCase() + s.slice(1); };
const near = (a, b) => { const x = new Set(a.match(WORD) ?? []), y = new Set(b.match(WORD) ?? []); if (!x.size || !y.size) return 0; let n = 0; x.forEach(w => { if (y.has(w)) n++; }); return n / Math.max(x.size, y.size); };

/** Cut a file into spots: at the hunks, and long ones where something new begins. */
function cut(file, max = 42) {
  const out = []; for (const h of file.hunks) {
    let part = [], n = 0; const push = () => { if (part.some(l => l.t !== ' ')) out.push({ head: h.head, lines: part }); part = []; n = 0; };
    h.lines.forEach((l, i) => { const fresh = /^(export|function|class|def |func |fn |pub |type |interface |async |const \w+ = (async )?\(|test\(|it\(|describe\(|create |alter |## |  (test|it)\()/i.test(l.text), left = h.lines.length - i; if (n >= max * .4 && fresh && left > 5 || n >= max && !l.text.trim()) push(); part.push(l); if (l.t !== ' ') n++; }); push();
  } return out;
}
/** Blocks that left one place and arrived in another. */
function moves(files) {
  const gone = new Map(), out = []; files.forEach((f, fi) => f.hunks.forEach(h => h.lines.forEach((l, i, all) => { if (l.t !== '-') return; const k = tight(l.text); if (k.length > 7) { const at = gone.get(k) ?? gone.set(k, []).get(k); if (at.length < 24) at.push({ fi, all, i, l }); } })));
  files.forEach((f, fi) => f.hunks.forEach(h => { for (let i = 0; i < h.lines.length; i++) { const l = h.lines[i]; if (l.t !== '+' || l.moved) continue; let best = null;
    for (const g of gone.get(tight(l.text)) ?? []) { if (g.l.moved) continue; const pairs = []; let a = g.i, b = i; while (b < h.lines.length && a < g.all.length) { const x = g.all[a], y = h.lines[b]; if (x.t !== '-' || y.t !== '+') break; if (tight(x.text) !== tight(y.text)) break; if (x.moved || y.moved) break; pairs.push([x, y]); a++; b++; } const solid = pairs.filter(([x]) => tight(x.text).length > 3).length; if (solid >= 3 && (!best || solid > best.solid)) best = { solid, pairs, from: g.fi }; }
    if (best) { const id = out.length; best.pairs.forEach(([x, y]) => { x.moved = y.moved = { id, same: best.from === fi && x.text !== y.text ? 'indent' : 'moved' }; }); out.push({ id, from: files[best.from].path, to: f.path, lines: best.pairs.length, a: best.pairs[0][0].a, b: best.pairs[0][1].b }); } } })); return out;
}

/** One word swapped for another, again and again: that is a new name, not a new idea. */
function renames(files) {
  const split = t => t.trim().match(/[A-Za-z_$][\w$]*|\d+|\S/g) ?? [], swaps = new Map();
  for (const f of files) for (const h of f.hunks) for (let i = 0; i < h.lines.length; i++) { if (h.lines[i].t !== '-') continue; let j = i; while (h.lines[j]?.t === '-') j++; const n = j - i; let k = j; while (h.lines[k]?.t === '+') k++; if (k - j === n) for (let q = 0; q < n; q++) { const a = split(h.lines[i + q].text), b = split(h.lines[j + q].text); if (a.length !== b.length) continue; const diff = new Set(a.map((x, z) => x === b[z] ? null : `${x}>${b[z]}`).filter(Boolean)); if (diff.size !== 1) continue; const w = [...diff][0], [x, y] = w.split('>'); if (!/^[A-Za-z_$]{2}/.test(x) || !/^[A-Za-z_$]{2}/.test(y) || /^(true|false|null|none|and|or|not|if|unless|let|const|var|public|private|protected)$/i.test(x) || /^(true|false|null|none|and|or|not|if|unless)$/i.test(y)) continue; (swaps.get(w) ?? swaps.set(w, []).get(w)).push(h.lines[i + q], h.lines[j + q]); } i = k - 1; }
  const out = []; for (const [w, list] of swaps) if (list.length >= 8) { const [from, to] = w.split('>'); list.forEach(l => { l.moved ??= { same: 'name' }; }); out.push({ from, to, times: list.length / 2 }); } return out;
}

/**
 * `past(path)` tells what was repaired in a file before: [{ when, title, loud }].
 * `scars(path)` tells which lines (by their old number) were put there by a repair: Map of line to { title, when, loud, sha }.
 * `cover(path)` tells which new lines a test ran, and which not: { hit: [lines], miss: [lines] }. Without a report we say nothing.
 */
export function read(files, { limit = 170, past = () => [], scars = () => null, cover = () => null } = {}) {
  const moved = moves(files), named = renames(files), all = files.map(f => f.hunks.flatMap(h => h.lines)), added = new Set(all.flat().filter(l => l.t === '+').map(l => tight(l.text)));
  const testsTouched = files.filter(f => kindOf(f.path) === 'test').map(f => f.path.toLowerCase()); let spots = [];
  files.forEach((f, fi) => { f.kind = kindOf(f.path); if (f.kind !== 'lock' && all[fi].some(l => l.t === '+' && l.text.length > 3000)) f.kind = 'made'; f.add = all[fi].filter(l => l.t === '+').length; f.del = all[fi].filter(l => l.t === '-').length; let parts = cut(f); if (!parts.length) parts = [{ head: '', lines: [] }]; parts.forEach((p, i) => spots.push({ id: `${fi}-${i}`, file: fi, path: f.path, ...p })); });
  if (spots.length > limit) { const by = new Map(); spots.forEach(s => { const o = by.get(s.file); if (o) o.lines = [...o.lines, ...s.lines]; else by.set(s.file, { ...s }); }); spots = [...by.values()]; }
  for (const s of spots) judge(s, files[s.file], added, testsTouched, past(files[s.file].old ?? s.path) ?? [], scars(files[s.file].old ?? s.path), cover(s.path));
  const { chapters, links } = order(spots, files); return { files: files.map(({ hunks, ...f }) => f), spots, chapters, links, moves: moved, names: named, sum: { files: files.length, add: files.reduce((n, f) => n + f.add, 0), del: files.reduce((n, f) => n + f.del, 0), peaks: spots.filter(s => s.heat >= CLOSE).length, quiet: spots.filter(s => s.quiet).length, spots: spots.length } };
}

function judge(s, f, added, tests, past, scars, cover) {
  const lines = s.lines.map(l => (l.text.length > 500 ? { ...l, text: l.text.slice(0, 500) } : l)), diff = lines.filter(l => l.t !== ' '), real = diff.filter(l => !l.moved && l.text.trim()), plus = real.filter(l => l.t === '+'), minus = real.filter(l => l.t === '-'); s.add = diff.filter(l => l.t === '+').length; s.del = diff.length - s.add; s.why = [];
  const first = diff[0], last = diff.at(-1); s.line = first ? first.b ?? first.a : 1; s.end = last ? last.b ?? last.a : 1; s.defs = [...new Set([...diff.map(l => l.text), s.head].flatMap(t => [...t.matchAll(DEF)].map(m => m[1])))].filter(w => !/^(the|and|for|not|exists|return|async|await|this|that|new)$/i.test(w)).slice(0, 12);
  const sly = diff.find(l => l.t === '+' && UNSEEN.test(l.text)), far = f.kind === 'lock' && diff.find(l => l.t === '+' && ELSEWHERE.test(l.text) && !USUAL.test(l.text)); if (sly || far) { const l = sly ?? far; s.why.push({ kind: sly ? 'unseen' : 'address', say: sly ? 'Has characters you cannot see' : 'A package from an unusual address', line: l.b, side: '+', ...(far ? { more: ELSEWHERE.exec(far.text)[1] } : {}) }); s.heat = sly ? 88 : 72; return; }
  const quiet = why => { s.quiet = why; s.heat = why === 'docs' ? 6 : 3; };
  if (f.kind === 'lock' || f.kind === 'made') return quiet('Written by a machine'); if (f.kind === 'image' || f.binary) return quiet('A picture or a binary file'); if (f.cut) { s.why.push({ kind: 'big', say: 'Too big to be shown by the site it comes from', line: 1 }); s.heat = 48; return; } if (!diff.length) return quiet(f.status === 'renamed' ? 'Only moved' : 'Nothing in it');
  if (!real.length) return quiet(diff.every(l => !l.moved || l.moved.same === 'name') ? 'Only a new name' : 'Only moved'); const squash = t => tight(real.filter(l => l.t === t).map(l => l.text).join('')).replace(/[,;()'"`]/g, ''); if (squash('+') === squash('-')) return quiet('Only tidied up'); if (real.every(l => IMPORT.test(l.text) || /^[\s}{,;)(\w]*$/.test(l.text) && !/\w\s*\(/.test(l.text) && real.some(x => IMPORT.test(x.text)) && l.text.trim().length < 24)) return quiet('Only imports'); if (f.kind === 'docs') return quiet('docs'); if (real.every(l => COMMENT.test(l.text))) return quiet('Only comments');
  const say = (kind, points, words, l, more) => { const o = s.why.find(w => w.kind === kind); if (o) { o.points += points * .15; return; } s.why.push({ kind, points, say: words, line: l.b ?? l.a, side: l.t, more }); }, test = f.kind === 'test', plainText = f.kind === 'style', guard = /(^|[/_.-])(auth\w*|roles?|permissions?|polic(y|ies)|access|acl|guards?|rbac|iam)([/_.-]|$)/i.test(f.path);
  for (const l of real) { if (COMMENT.test(l.text)) continue; for (const [kind, points, words, side, r] of SIGNS) if ((side === '*' || side === l.t) && r.test(l.text) && !((test || plainText) && kind !== 'secret') && !(kind === 'money' && f.kind !== 'code' && f.kind !== 'data') && !(IMPORT.test(l.text) && kind !== 'secret')) say(kind, points * (l.t === '-' ? .5 : 1), words, l); }
  for (const l of minus) { const t = TEST.exec(l.text); if (t && !added.has(tight(l.text))) say('test', 46, 'A test disappeared', l, t[2] ?? t[3] ?? t[4] ?? t[5]); else if (!test && CHECK.test(l.text) && !COMMENT.test(l.text) && !added.has(tight(l.text)) && !plus.some(p => CHECK.test(p.text) && near(p.text, l.text) > .55)) say('check', /auth|staff|admin|permission|role|login|owner|twice|unique|already/i.test(l.text) ? 52 : 30, 'A check disappeared', l, l.text.trim().slice(0, 80)); }
  if (guard && !test && f.kind === 'code') { const l = plus.find(l => /['"`]/.test(l.text)) ?? real[0]; if (!s.why.some(w => w.kind === 'access')) say('access', 40, 'Changes who may do what', l); }
  /* a line that was put there by a repair: is it going away, or are we working right next to it? */
  if (scars && !test) { const hit = l => l.a !== undefined && scars.get(l.a), gone = minus.filter(l => hit(l) && l.text.trim().length > 3 && !added.has(tight(l.text))), beside = lines.filter(l => l.t === ' ' && hit(l) && l.text.trim().length > 3), pick = list => list.map(hit).sort((a, b) => b.loud - a.loud || b.when - a.when)[0];
    if (gone.length) { const r = pick(gone); s.scar = { ...r, gone: true, lines: gone.filter(l => hit(l).sha === r.sha).map(l => l.text) }; say('undo', r.loud ? 90 : 56, 'Takes out an old fix', gone.find(l => hit(l).sha === r.sha), r.title); } else if (beside.length) { const r = pick(beside); s.scar = { ...r, gone: false }; say('beside', r.loud ? 16 : 6, 'Right next to an old fix', beside.find(l => hit(l).sha === r.sha), r.title); } }
  for (const m of minus) { if (COMMENT.test(m.text)) continue; const p = plus.find(p => p.text !== m.text && tight(p.text).replace(NUMBERS, '#') === tight(m.text).replace(NUMBERS, '#')); if (!p) continue; const a = m.text.match(NUMBERS) ?? [], b = p.text.match(NUMBERS) ?? [], i = a.findIndex((x, k) => x !== b[k]); if (i >= 0) say('number', /max|min|limit|timeout|ttl|rate|price|amount|retry|size|allow|enabled|per_?day/i.test(p.text) ? 34 : 18, 'One value changed', p, `${a[i]} → ${b[i]}`); }
  if (f.kind === 'packages') { const nameOf = l => /["']?([@\w./-]+)/.exec(l.text.trim())?.[1], had = new Set(minus.map(nameOf)), all = plus.filter(l => /["'][@\w./-]+["']\s*:\s*["'][\^~\d*]|^[\w.-]+\s*(==|>=|=)/.test(l.text.trim()) && nameOf(l) !== 'version'), n = all.find(l => !had.has(nameOf(l))) ?? all[0]; if (n) say('package', 26, had.has(nameOf(n)) ? 'Another version of a package' : 'A new package', n, nameOf(n)); } if (f.kind === 'flow') say('flow', 14, 'Changes how it goes live', real[0]); if (f.kind === 'data' && !s.why.length) say('data', 14, 'Changes stored data', real[0]);
  const turns = f.kind === 'code' ? plus.filter(l => !COMMENT.test(l.text) && TURN.test(l.text)).length : 0; if (turns >= 5) say('logic', 0, 'Many ways through the code', plus.find(l => TURN.test(l.text)), `${turns} branches`); if (past.length && f.kind === 'code' && !s.scar) say('before', 0, past.some(p => p.loud) ? 'It went wrong here before' : 'Fixed before', plus[0] ?? minus[0], past.length > 1 ? `${past.length} times` : past[0].title);
  const stem = f.path.split('/').at(-1).replace(/\.[^.]+$/, '').toLowerCase(); const alone = f.kind === 'code' && plus.length > 14 && !tests.some(t => t.includes(stem)); if (alone && !cover) say('untested', 8, 'No test came along', plus[0]);
  /* a report of the tests knows better than we do. It can make a place higher, and never lower */
  if (cover && f.kind === 'code') { const miss = new Set(cover.miss), bare = plus.filter(l => miss.has(l.b) && !COMMENT.test(l.text)); if (bare.length) { s.bare = bare.map(l => l.b); say('bare', Math.min(34, 12 + bare.length * 2), 'No test runs this', bare[0], bare.length > 1 ? `${bare.length} lines` : undefined); } }
  const old = s.why.reduce((n, w) => n + (w.kind === 'undo' ? w.points : 0), 0), signs = s.why.reduce((n, w) => n + w.points, 0) - old + (alone && cover ? 8 : 0), body = plus.filter(l => !COMMENT.test(l.text)).map(l => l.text);
  const calls = body.reduce((n, t) => n + (t.match(CALL)?.length ?? 0), 0), deep = Math.max(0, ...body.map(inwards));
  const shape = W.base + W.size * more(body.length) + W.turns * more(turns) + W.calls * more(calls) + W.deep * deep + W.past * Math.min(3, past.length) + (EXAMPLE.test(f.path) ? W.example : 0);
  const points = f.kind === 'code' ? old + signs * W.signs + Math.max(0, shape) : signs + Math.min(14, real.length * .22); s.heat = Math.max(5, Math.min(99, Math.round(100 * (1 - Math.exp(-points / (test ? 90 : 72))))));
  if (!test && s.why.some(w => GRAVE.test(w.kind) && w.points > 20)) s.heat = Math.max(s.heat, CLOSE);
  /* a check that goes away with nothing in its place needs a person, however small the change is */
  if (f.kind === 'code' && s.why.some(w => w.kind === 'check') && !plus.some(l => CHECK.test(l.text) && !COMMENT.test(l.text))) s.heat = Math.max(s.heat, CLOSE);
  /* nothing special stands out, only what the code looks like. Then say that, because nobody should wonder why they are here */
  if (f.kind === 'code' && !s.why.length && s.heat >= OVER) say('shape', 0, body.length >= 12 ? 'A lot of new code' : calls >= 5 ? 'Calls a lot of other code' : deep >= 3 ? 'Deeply nested' : turns ? 'Makes a decision' : 'New code', plus.find(l => !COMMENT.test(l.text)) ?? real[0], body.length >= 12 ? `${body.length} lines` : undefined);
  s.why.sort((a, b) => b.points - a.points); s.why = s.why.slice(0, 5).map(({ points, ...w }) => w);
}

/** What belongs together, and in which order to read it: the hottest story first, because attention fades; in it, first what things are and then who uses them; quiet things last. */
function order(spots, files) {
  const at = new Map(); spots.forEach((s, i) => { if (!s.quiet) s.defs.forEach(d => (at.get(d) ?? at.set(d, []).get(d)).push(i)); }); const links = [], seen = new Set(), up = files.map((_, i) => i), top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, size = files.map(() => 1), tie = (a, b) => { a = top(a); b = top(b); if (a !== b && size[a] + size[b] <= 7) { up[b] = a; size[a] += size[b]; } };
  spots.forEach((s, i) => { /* a translation or a stylesheet can hold the same word, but it does not use the function */ if (s.quiet || !/^(code|test|data)$/.test(files[s.file].kind) || /\.(json|ya?ml|toml|html?)$/i.test(s.path)) return; const words = new Set(s.lines.filter(l => l.t !== '-').flatMap(l => l.text.match(WORD) ?? [])); for (const w of words) { const d = at.get(w); if (!d || d.length > 3) continue; for (const j of d) { if (i === j || seen.has(`${j}>${i}`)) continue; if (s.defs.includes(w) && j > i) continue; seen.add(`${j}>${i}`); links.push({ from: spots[j].id, to: s.id, name: w }); } } });
  const spot = new Map(spots.map(s => [s.id, s])), weight = new Map(); links.forEach(l => { const a = spot.get(l.from).file, b = spot.get(l.to).file; if (a !== b) { const k = a < b ? `${a},${b}` : `${b},${a}`; weight.set(k, (weight.get(k) ?? 0) + 1); } }); [...weight].sort((a, b) => b[1] - a[1]).forEach(([k]) => tie(...k.split(',').map(Number)));
  files.forEach((f, i) => { if (f.kind !== 'test') return; const stem = f.path.split('/').at(-1).replace(/[._-]?(test|spec)s?/gi, '').replace(/\.[^.]+$/, '').toLowerCase(), j = files.findIndex((g, k) => k !== i && g.kind === 'code' && stem && g.path.toLowerCase().includes(stem)); if (j >= 0) tie(j, i); });
  const groups = new Map(); spots.forEach(s => { const k = s.quiet ? 'quiet' : top(s.file); (groups.get(k) ?? groups.set(k, []).get(k)).push(s); }); let list = [...groups].filter(([k]) => k !== 'quiet').map(([, g]) => g).sort((a, b) => Math.max(...b.map(s => s.heat)) - Math.max(...a.map(s => s.heat)) || b.length - a.length);
  if (list.length > 9) { const small = list.slice(8).flat(); list = [...list.slice(0, 8), small]; small.rest = true; } if (groups.get('quiet')) { const q = groups.get('quiet'); q.quiet = true; list.push(q); }
  const used = new Set(), chapters = list.map((g, n) => { const deep = new Map(), depth = (s, path = new Set()) => { if (deep.has(s.id)) return deep.get(s.id); if (path.has(s.id)) return 0; path.add(s.id); const d = Math.max(0, ...links.filter(l => l.to === s.id && g.includes(spot.get(l.from))).map(l => depth(spot.get(l.from), path) + 1)); deep.set(s.id, d); return d; };
    if (!g.quiet) g.sort((a, b) => (files[a.file].kind === 'test') - (files[b.file].kind === 'test') || Math.min(3, depth(a)) - Math.min(3, depth(b)) || a.file - b.file || a.line - b.line); const hot = [...g].sort((a, b) => b.heat - a.heat)[0], base = human(hot.path.split('/').at(-1)); let title = g.quiet ? 'Quick to skim' : g.rest ? 'Smaller things' : /^(index|main|mod|init|utils?|routes?|page|types?|handlers?|controller|service|models?|views?|test|spec|lib|core|common|package|\d+)$/i.test(base) || base.length < 3 ? human(hot.path.split('/').slice(-2).join(' ')) : base.replace(/^\d+ /, ''); title = title && title[0].toUpperCase() + title.slice(1); if (used.has(title)) title = human(hot.path.split('/').slice(-2).join(' ')); used.add(title); g.forEach(s => { s.chapter = n; }); return { title, quiet: !!g.quiet, heat: hot.heat, spots: g.map(s => s.id) }; });
  return { chapters, links };
}
