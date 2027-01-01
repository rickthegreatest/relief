#!/usr/bin/env node
import { execFile, spawn } from 'node:child_process'; import { existsSync } from 'node:fs'; import { resolve } from 'node:path'; import { parseArgs, promisify } from 'node:util';
const warn = process.emitWarning; process.emitWarning = (w, ...a) => { if (!/SQLite/.test(String(w))) warn.call(process, w, ...a); };
const HELP = `well-spotted                     the change in this folder, compared with your main branch
well-spotted <link>              a pull request or merge request
well-spotted <link to a project> everything that waits for review
well-spotted --wait              for your AI: opens the change, waits for you, and prints your review
well-spotted serve               for a team
well-spotted log                 who looked at what, as a table (csv)

  --base <branch>                compare with another branch
  --coverage <file>              the report of your tests. Without it, Well Spotted looks in the usual places
  --text                         only print where to look, for <link>
  --comment                      put that under the pull request, as one comment that stays up to date
  --port <number>                3600, or the next one that is free
  --host <address>               127.0.0.1, or 0.0.0.0 for "serve"
  --no-open                      do not open a browser`;
try {
  const { values: v, positionals: [what] } = parseArgs({ allowPositionals: true, options: { base: { type: 'string' }, port: { type: 'string' }, host: { type: 'string' }, coverage: { type: 'string' }, wait: { type: 'boolean' }, text: { type: 'boolean' }, comment: { type: 'boolean' }, 'no-open': { type: 'boolean' }, help: { type: 'boolean', short: 'h' } } }); if (v.help || what === 'help') { console.log(HELP); process.exit(0); }
  const [{ readConfig }, { createForge, linkOf, parseLink }] = await Promise.all([import('../src/config.js'), import('../site/lib/forge.js')]), s = readConfig(); if (v.port) s.port = Number(v.port); const serve = what === 'serve'; s.host = v.host ?? (s.host || (serve ? '0.0.0.0' : '127.0.0.1'));
  if (what === 'log') { const { createStore } = await import('../src/store.js'), q = x => (x == null ? '' : /[",\n]|^[=+\-@]/.test(String(x)) ? `"${/^[=+\-@]/.test(String(x)) ? "'" : ''}${String(x).replaceAll('"', '""')}"` : x); if (!existsSync(s.db)) throw new Error('Nobody looked at anything yet'); console.log('time,who,account,change,version,what,place'); for (const r of createStore(s.db).looked()) console.log([new Date(r.at).toISOString(), r.who, r.account, r.change, r.version, r.what, r.place].map(q).join(',')); process.exit(0); }
  const link = what && !serve ? parseLink(what) : null; if (what && !serve && !link) throw new Error(`"${what}" is not a link to a pull request.\n\n${HELP}`); if ((v.text || v.comment) && !link?.number) throw new Error('--text and --comment need a link to one pull request'); if (v.wait && (serve || link && !link.number)) throw new Error('--wait is for one change: this folder, or a link to one pull request');
  /* with --wait, only the review itself goes to the output. Everything else is for the person at the terminal */
  const tell = v.wait ? console.error : console.log, mine = /^(127\.|localhost)/.test(s.host); if (mine) for (const f of s.forges) if (!f.token && f.kind === 'github' && (!link || link.host === f.host)) f.token = await promisify(execFile)('gh', ['auth', 'token', '--hostname', f.host], { timeout: 4000 }).then(r => r.stdout.trim(), () => '');     // only for yourself, on your own computer
  const { fromFolder, tested } = await import('../src/git.js'), file = v.coverage && resolve(v.coverage), folder = what ? null : { dir: process.cwd(), base: v.base, coverage: file }, coverage = link && file ? c => tested(process.cwd(), c.files, file) : null;
  if (v.text || v.comment) { const { plainly, report } = await import('../src/report.js'), k = s.forges.find(f => f.host === link.host); if (!k) throw new Error(`Well Spotted does not know ${link.host}. Add it to "forges" in well-spotted.json`); const f = createForge({ ...k, incidents: s.incidents, agent: 'well-spotted' }), c = await f.change(link.repo, link.number); Object.assign(c, await f.history(c).catch(() => ({}))); if (coverage) c.cover = await coverage(c); const t = report(c, { ...link, kind: k.kind }, { url: s.url || null }); console.log(v.comment ? await f.remark(c, t) : plainly(t)); process.exit(0); }
  if (folder) { const c = await fromFolder(folder.dir, folder); if (!c.files.length) { console.log(`Nothing changed since ${c.base}.`); process.exit(0); } }
  const { createSpotted } = await import('../src/server.js'); let app, at; for (let i = 0; ; i++) { app = createSpotted(s, { folder, coverage, waits: !!v.wait, quiet: !!v.wait }); try { at = await app.listen(); break; } catch (e) { await app.close().catch(() => {}); if (e.code !== 'EADDRINUSE') throw e; if (serve || v.port || i > 40) throw new Error(`Port ${s.port} is taken. Choose another one: --port ${s.port + 1}`); s.port++; } }
  const url = s.url || `http://${/^(0\.0\.0\.0|::)$/.test(s.host) ? 'localhost' : s.host}:${at.port}`, to = link ? link.number ? `${url}/map.html?pr=${encodeURIComponent(linkOf(link))}` : `${url}/sea.html?at=${encodeURIComponent(linkOf(link))}` : folder ? `${url}/map.html?here` : url; tell(`\n  Well Spotted  ${to}\n`); if (v.wait) tell('  Waiting for your review…'); else if (app.scout.name) tell(`  ${app.scout.name} can ask questions.`); if (link && !s.forges.some(f => f.host === link.host && f.token)) tell(`  Without a key for ${link.host} it only sees public work, a few times an hour.`);
  if (!serve && !v['no-open'] && (process.stdout.isTTY || v.wait)) { const [cmd, ...a] = process.platform === 'darwin' ? ['open', to] : process.platform === 'win32' ? ['rundll32', 'url.dll,FileProtocolHandler', to] : ['xdg-open', to]; spawn(cmd, a, { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); }
  let ending = false; for (const k of ['SIGINT', 'SIGTERM']) process.on(k, () => { if (ending) process.exit(0); ending = true; app.close().then(() => process.exit(v.wait ? 130 : 0)); });
  if (v.wait) { const { letter } = await import('../site/lib/words.js'), r = await app.finished; process.stdout.write(letter(r)); await app.close(); process.exit(0); }
} catch (e) { console.error(e.message); process.exit(1); }
