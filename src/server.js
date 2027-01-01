/** Well Spotted as a server: the same site, plus private code, reviewing together, AI, and signing in. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { createForge, linkOf, parseLink } from '../site/lib/forge.js';
import { coverOf, pack, parseCover, unpack } from '../site/lib/cover.js';
import { fromFolder, mark, whole } from './git.js';
import { createLive } from './live.js';
import { createLogin, describe } from './login.js';
import { createScout } from './scout.js';
import { createStore, hash, need, Oops, token } from './store.js';
import { refuse } from './socket.js';

const SITE = fileURLToPath(new URL('../site/', import.meta.url)), TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg' };
const LOCAL = /^(127\.\d+\.\d+\.\d+|localhost|::1)$/, cookies = req => Object.fromEntries((req.headers.cookie ?? '').split(/;\s*/).map(c => { const i = c.indexOf('='); return [c.slice(0, i), c.slice(i + 1)]; }));

export function createSpotted(settings, { folder = null, coverage = null, waits = false, get = fetch, quiet = false, now = Date.now } = {}) {
  const { forges, url } = settings, providers = settings.login.map(describe), locked = providers.length > 0, https = url.startsWith('https:'); for (const p of providers) if (p.wide) throw new Error(`Everybody in the world has an account at ${p.name}. Say who may come in: "allow": ["example.com"]`);
  if (!locked && !LOCAL.test(settings.host) && !settings.open && (forges.some(f => f.token) || folder)) throw new Error('Well Spotted would show private code to everybody who can reach this computer. Add "login", or listen on 127.0.0.1 only, or say "open": true if your network is the lock');
  const store = createStore(settings.db, { now, keepDays: settings.keepDays }), scout = createScout({ agents: settings.agents, perHour: settings.aiPerHour, now }), login = createLogin({ providers, back: `${url}/sign-in/back`, get, now }), sessions = new Map(), cache = new Map(), files = new Map(), heads = new Map();
  const log = (what, more = {}) => { if (quiet) return; console.log(settings.log === 'json' ? JSON.stringify({ at: new Date(now()).toISOString(), what, ...more }) : `${new Date(now()).toISOString().slice(11, 19)} ${what}${Object.keys(more).length ? ` ${Object.values(more).filter(Boolean).join(' ')}` : ''}`); };

  /* ---- who is this, and what may they see ---- */
  const visitor = req => { if (!locked) return { id: 'all', name: 'Someone', account: null }; const s = sessions.get(hash(cookies(req)['well-spotted'] ?? '')); return s && s.ends > now() ? s.who : null; };
  const may = l => !settings.only.length || settings.only.some(p => { const full = `${l.host}/${l.repo}`.toLowerCase(), q = String(p).toLowerCase(); return q.endsWith('/*') ? full.startsWith(q.slice(0, -1)) : full === q; });
  /** With somebody's own GitHub or GitLab sign-in we use their own key: they see what they may see, nothing else. */
  const forgeFor = (who, l) => { const f = forges.find(f => f.host === l.host); need(f, `This server does not know ${l.host}. Add it to "forges"`, 404); need(may(l), 'This project is not on the list here', 403); const own = who.keys?.[l.host]; return createForge({ kind: f.kind, host: f.host, api: f.api, token: own ?? f.token, get, incidents: settings.incidents, agent: 'well-spotted' }); };
  const scope = (who, l) => (who.keys?.[l.host] ? who.id : 'all'), remember = async (key, ttl, make) => { const c = cache.get(key); if (c && c.ends > now()) return c.value; const value = Promise.resolve().then(make); cache.set(key, { value, ends: now() + ttl }); value.catch(() => cache.delete(key)); if (cache.size > 60) cache.delete(cache.keys().next().value); return value; };
  const linked = (text, whole) => { const l = parseLink(text); need(l && (whole || l.number), 'That does not look like a pull request', 400); const f = forges.find(f => f.host === l.host); return f && f.kind !== l.kind && !l.number ? { ...l, kind: f.kind } : l; };
  const change = (who, l, fresh) => { const key = linkOf(l), k = `${scope(who, l)}|${key}`; if (fresh) cache.delete(k); return remember(k, 60_000, async () => { const c = await forgeFor(who, l).change(l.repo, l.number), kept = store.cover(key, c.head); c.cover = coverage ? await coverage(c) : kept ? coverOf(unpack(kept), c.files) : {}; heads.set(key, c.head); if (heads.size > 500) heads.delete(heads.keys().next().value); return c; }); };
  let at = null; const here = fresh => { need(folder, 'No folder here', 404); if (fresh) cache.delete('here'); return remember('here', 30_000, async () => { at = await mark(folder.dir, { base: folder.base }).catch(() => null); const c = await fromFolder(folder.dir, { base: folder.base, incidents: settings.incidents, coverage: folder.coverage }); heads.set(`here:${c.repo}:${c.branch}`, c.head); return c; }); };
  const live = createLive({ store, now, version: key => heads.get(key) ?? null, allowed: async (who, key) => { if (/^example:[a-z]{1,20}$/.test(key)) return true; if (key.startsWith('here:')) { const c = await here(); return key === `here:${c.repo}:${c.branch}`; } const l = linked(key); return linkOf(l) === key && !!(await change(who, l)); } });

  /* ---- something new? While somebody looks, we look too: every few seconds at a folder, every minute at a pull request ---- */
  const known = new Map(); let looking = false; async function peek() {
    if (looking) return; looking = true; const t0 = now();
    for (const [key, r] of live.rooms) { const k = known.get(key) ?? { next: 0, is: null }; if (!r.people.size || key.startsWith('example:') || k.next > now()) continue; known.set(key, k);
      try {
        if (key.startsWith('here:')) { const is = await mark(folder.dir, { base: folder.base }); if (at && at !== is) { cache.delete('here'); live.news(key); } at = is; k.next = now() + Math.max(1500, (now() - t0) * 10); continue; }
        k.next = now() + 60_000; const l = linked(key), who = [...r.people.values()].map(p => p.who).find(w => w.keys?.[l.host]) ?? { id: 'all' }, f = forgeFor(who, l); if (!f.own) continue; const is = await f.head(l.repo, l.number); if (k.is ? k.is !== is : heads.has(key) && heads.get(key) !== is) { log('new version', { link: key }); live.news(key); } k.is = is;
      } catch { k.next = now() + 60_000; }
    }
    for (const key of known.keys()) if (!live.rooms.has(key)) known.delete(key); looking = false;
  }
  const watch = setInterval(peek, 1500); watch.unref();

  /** A build brings the report of its tests: which lines ran. It has its own key, and can do nothing else. */
  async function report(req, res, u) {
    need(settings.buildKey, 'Nothing here', 404); need(req.method === 'POST', 'Send it with POST', 405); need(hash(/^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1] ?? '') === hash(settings.buildKey), 'That is not the key', 401);
    const l = linked(u.searchParams.get('link')), head = u.searchParams.get('version') ?? ''; need(forges.some(f => f.host === l.host) && may(l), 'This project is not on the list here', 403); need(/^[0-9a-f]{7,64}$/.test(head), 'Which version? Add &version= and the full number of the commit'); const map = parseCover((await bytes(req, 60_000_000)).toString('utf8')); need(map.size, 'Well Spotted cannot read this report. Try LCOV or Cobertura', 422);
    const key = linkOf(l); store.covered(key, head, pack(map)); for (const k of cache.keys()) if (k.endsWith(`|${key}`)) cache.delete(k); live.news(key); log('tests', { link: key }); send(req, res, 200, 'application/json', Buffer.from(JSON.stringify({ files: map.size })), { 'cache-control': 'no-store' });
  }

  /* ---- questions from the page ---- */
  let done; const finished = new Promise(ok => { done = ok; });
  const api = {
    'GET me': async (who) => ({ name: who.account ? who.name : null, ai: scout.name, live: true, here: !!folder, ...(waits ? { waits: true } : {}), review: forges.filter(f => who.keys?.[f.host] ?? f.token).map(f => f.host) }),
    'GET here': () => here(true), 'GET change': (who, q) => change(who, linked(q.get('link')), true).then(({ refs, ...c }) => c),
    'GET said': async (who, q) => { const l = linked(q.get('link')); return forgeFor(who, l).said(await change(who, l)); },
    'GET late': async (who, q) => { const l = linked(q.get('link')), c = await change(who, l); return remember(`late|${scope(who, l)}|${linkOf(l)}|${c.head}`, 600_000, () => forgeFor(who, l).history(c)); },
    'GET grow': async (who, q) => { const l = linked(q.get('link')), c = await change(who, l); return remember(`grow|${scope(who, l)}|${linkOf(l)}|${c.head}`, 600_000, () => forgeFor(who, l).commits(c)); },
    'GET whole': async (who, q) => { const path = q.get('path') ?? '', l = q.get('link') && linked(q.get('link')), c = l ? await change(who, l) : await here(); need(c.files.some(f => f.path === path && f.status !== 'removed'), 'Only files in this change', 404); return { lines: l ? await forgeFor(who, l).whole(c, path) : await whole(folder.dir, path, { base: folder.base }) }; },
    'GET sea': (who, q) => { const l = linked(q.get('link'), true), f = forgeFor(who, l); return remember(`sea|${scope(who, l)}|${linkOf(l)}`, 120_000, async () => ({ repo: l.repo, list: await f.waiting(l.repo, f.own ? 24 : 8) })); },
    'POST review': async (who, q, b) => {
      const l = linked(b.link), f = forgeFor(who, l), c = await change(who, l); need(['approve', 'comment', 'changes'].includes(b.verdict), 'Approve, comment or changes?'); need(f.own, `Well Spotted needs a key for ${l.host} to send reviews`, 403);
      const notes = (Array.isArray(b.notes) ? b.notes : []).slice(0, 200).map(n => ({ path: String(n.path).slice(0, 400), line: Number(n.line) || 1, side: n.side === 'LEFT' ? 'LEFT' : 'RIGHT', text: String(n.text).slice(0, 4000) + (who.account && !who.keys?.[l.host] ? `\n\n${who.name}` : ''), ...(n.loose ? { loose: true } : {}) })); need(!b.head || b.head === c.head, 'Somebody changed it while you were reading. Load it again', 409);
      const r = await f.review(c, { verdict: b.verdict, body: `${String(b.body ?? '').slice(0, 8000)}${who.account && !who.keys?.[l.host] ? `\n\n${who.name}` : ''}`, notes }); store.record(who, linkOf(l), c.head, b.verdict, String(b.body ?? '').split('\n').at(-1).slice(0, 300)); log('review', { who: who.account ? who.name : '', link: linkOf(l), verdict: b.verdict }); live.gone(linkOf(l), (Array.isArray(b.notes) ? b.notes : []).map(n => String(n.id))); return r;
    },
    /** Somebody, often an AI, started Well Spotted and waits in the terminal for what you think. */
    'POST done': (who, q, b) => { need(waits, 'Nobody is waiting', 404); need(['approve', 'comment', 'changes'].includes(b.verdict), 'Approve, comment or changes?'); const t = (v, n) => String(v ?? '').slice(0, n), notes = (Array.isArray(b.notes) ? b.notes : []).slice(0, 200).map(n => ({ path: t(n.path, 400), line: Number(n.line) || 1, side: n.side === 'LEFT' ? 'LEFT' : 'RIGHT', text: t(n.text, 4000), code: t(n.code, 300), ...(n.loose ? { loose: true } : {}) })); store.record(who, t(b.key, 300), null, b.verdict, t(b.record, 300)); setTimeout(done, 150, { verdict: b.verdict, words: t(b.words, 8000), record: t(b.record, 2000), notes }); return { ok: true }; },
  };
  async function flyAhead(who, req, res) {
    const b = await body(req, 600_000); need(Array.isArray(b.spots) && b.spots.length > 0 && b.spots.length <= 12, 'One to twelve places'); const spots = b.spots.map(s => { need(/^[\w-]{1,40}$/.test(s?.id ?? '') && Array.isArray(s.lines), 'What is that?'); return { id: s.id, path: s.path, head: s.head, lines: s.lines, why: Array.isArray(s.why) ? s.why.slice(0, 6) : [], scar: s.scar && typeof s.scar === 'object' ? s.scar : null }; });
    const stop = new AbortController(); res.on('close', () => stop.abort()); let begun = false; const begin = () => { if (!begun) { begun = true; res.writeHead(200, { ...HEAD, 'content-type': 'application/x-ndjson', 'cache-control': 'no-store', 'x-accel-buffering': 'no' }); } };
    try { await scout.fly({ title: b.title, spots }, a => { begin(); res.write(`${JSON.stringify(a)}\n`); }, stop.signal); begin(); res.end(); } catch (e) { if (stop.signal.aborted) return; if (!begun) throw e instanceof Oops ? e : new Oops(502, `${scout.name}: ${e.message}`); res.end(`${JSON.stringify({ error: e.message })}\n`); }
  }

  /* ---- the web server around it ---- */
  const HEAD = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'cross-origin-opener-policy': 'same-origin', ...(https ? { 'strict-transport-security': 'max-age=31536000' } : {}) };
  const bytes = (req, max) => new Promise((ok, no) => { let n = 0; const parts = []; req.on('data', d => { n += d.length; if (n > max) { no(new Oops(413, 'That is too much at once')); req.destroy(); } else parts.push(d); }); req.on('end', () => ok(Buffer.concat(parts))); req.on('error', no); });
  const body = async (req, max = 400_000) => { let j; const b = await bytes(req, max); try { j = JSON.parse(b.toString()); } catch { /* not JSON */ } need(j && typeof j === 'object' && !Array.isArray(j), 'What is that?'); return j; };
  const mine = req => { const o = req.headers.origin; if (!o) return true; try { return new URL(o).host === req.headers.host || (!!url && o === new URL(url).origin); } catch { return false; } };
  const jar = (name, value, age) => `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${https ? '; Secure' : ''}`, away = (res, to, set) => { res.writeHead(302, { ...HEAD, location: to, ...(set ? { 'set-cookie': set } : {}), 'cache-control': 'no-store' }).end(); }, home = t => typeof t === 'string' && /^\/(?![/\\])[^\s\\]*$/.test(t) ? t : '/';
  const send = (req, res, status, type, data, more = {}) => { const zip = data.length > 900 && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '') && !/woff2|png|jpeg/.test(type), out = zip ? gzipSync(data, { level: 6 }) : data; res.writeHead(status, { ...HEAD, 'content-type': type, vary: 'accept-encoding', ...(zip ? { 'content-encoding': 'gzip' } : {}), 'content-length': out.length, ...more }).end(req.method === 'HEAD' ? undefined : out); };
  async function page(req, res, path) { const p = normalize(join(SITE, path.endsWith('/') ? `${path}index.html` : path)); need(p.startsWith(SITE) && !p.slice(SITE.length).split(sep).some(x => x.startsWith('.')) && Object.hasOwn(TYPE, extname(p)), 'Nothing here', 404); let f = files.get(p); if (!f || process.env.DEV) { const data = await readFile(p).catch(() => null); need(data, 'Nothing here', 404); f = { data, tag: `"${hash(data.toString('latin1')).slice(0, 20)}"` }; files.set(p, f); } if (req.headers['if-none-match'] === f.tag) return res.writeHead(304, { ...HEAD, etag: f.tag }).end(); send(req, res, 200, TYPE[extname(p)], f.data, { etag: f.tag, 'cache-control': 'no-cache' }); }
  async function answer(req, res) {
    const u = new URL(req.url, 'http://well-spotted'), path = u.pathname; if (path === '/health') { need(store.alive(), 'No', 503); return send(req, res, 200, 'application/json', Buffer.from('{"ok":true}')); }
    if (locked && path === '/sign-in') { const n = u.searchParams.get('with'), to = home(u.searchParams.get('to')); if (n === null && providers.length > 1) { const names = providers.map((p, i) => `<a class="btn main" href="?with=${i}&to=${encodeURIComponent(to)}">${p.name.replace(/[<>&"]/g, '')}</a>`).join(''); return send(req, res, 200, TYPE['.html'], Buffer.from(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Well Spotted</title><link rel="stylesheet" href="/style.css"><body class="door"><main><h1>Well Spotted</h1>${names}</main>`)); } const g = await login.begin(Number(n ?? 0), to); return away(res, g.url, jar('well-spotted-state', g.state, 600)); }
    if (locked && path === '/sign-in/back') { const { who, next } = await login.finish(u.searchParams, cookies(req)['well-spotted-state']), t = token(24), p = providers.find(p => p.url === who.source); for (const [k, s] of sessions) if (s.ends < now()) sessions.delete(k); sessions.set(hash(t), { ends: now() + settings.sessionHours * 3_600_000, who: { id: hash(`${who.source}|${who.sub}`), name: String(who.name ?? 'Someone').slice(0, 60), account: who.email ?? `${who.source}|${who.sub}`, keys: who.key && p?.forge ? { [p.host]: who.key } : {} } }); store.record({ name: who.name ?? 'Someone', account: who.email ?? who.sub }, '-', null, 'signed in'); log('signed in', { who: who.name }); return away(res, home(next), [jar('well-spotted', t, settings.sessionHours * 3600), jar('well-spotted-state', '', 0)]); }
    if (locked && path === '/sign-out') { need(req.method === 'POST' && mine(req), 'No', 403); sessions.delete(hash(cookies(req)['well-spotted'] ?? '')); return away(res, '/', jar('well-spotted', '', 0)); }
    if (path === '/api/coverage') return report(req, res, u);
    if (path.startsWith('/api/')) { const who = visitor(req), name = `${req.method} ${path.slice(5)}`; if (!who) { if (name === 'GET me') return send(req, res, 200, 'application/json', Buffer.from(JSON.stringify({ signIn: true })), { 'cache-control': 'no-store' }); throw new Oops(401, 'Sign in first'); }
      if (req.method === 'POST') need(mine(req) && /^application\/json\b/.test(req.headers['content-type'] ?? ''), 'Not from there', 403); if (name === 'POST scout') return flyAhead(who, req, res); need(Object.hasOwn(api, name), 'Nothing here', 404); const out = await api[name](who, u.searchParams, req.method === 'POST' ? await body(req) : null); return send(req, res, 200, 'application/json', Buffer.from(JSON.stringify(out)), { 'cache-control': 'no-store' }); }
    need(req.method === 'GET' || req.method === 'HEAD', 'Nothing here', 405); await page(req, res, decodeURIComponent(path));
  }
  const server = createServer((req, res) => { answer(req, res).catch(e => { const status = e.status >= 400 && e.status < 600 ? e.status : e instanceof URIError ? 400 : 500; if (status === 500) { log('error', { message: e.message }); if (process.env.DEV) console.error(e); } if (res.headersSent) return res.destroy(); send(req, res, status, /^\/api\//.test(req.url) ? 'application/json' : 'text/plain; charset=utf-8', Buffer.from(/^\/api\//.test(req.url) ? JSON.stringify({ error: status === 500 ? 'Something broke on our side' : e.message }) : status === 500 ? 'Something broke on our side' : e.message)); }); });
  server.on('upgrade', (req, socket, rest) => { const u = new URL(req.url, 'http://well-spotted'), who = visitor(req); if (u.pathname !== '/live') return refuse(socket, 404, 'Not Found'); if (!who) return refuse(socket, 401, 'Unauthorized'); if (!mine(req)) return refuse(socket, 403, 'Forbidden'); live.join(req, socket, rest, who, u.searchParams.get('room') ?? '').catch(() => socket.destroy()); }); server.requestTimeout = 60_000; server.headersTimeout = 15_000;
  return { server, store, scout, live, finished, peek, listen: () => new Promise((ok, no) => { server.once('error', no); server.listen(settings.port, settings.host || '127.0.0.1', () => { scout.warm(); ok(server.address()); }); }), close: () => new Promise(ok => { clearInterval(watch); live.close(); scout.close(); server.close(() => { store.close(); ok(); }); server.closeIdleConnections(); setTimeout(() => server.closeAllConnections(), 800).unref(); }) };
}
