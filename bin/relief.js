#!/usr/bin/env node
import { execFile, spawn } from 'node:child_process'; import { existsSync } from 'node:fs'; import { parseArgs, promisify } from 'node:util';
const warn = process.emitWarning; process.emitWarning = (w, ...a) => { if (!/SQLite/.test(String(w))) warn.call(process, w, ...a); };
const HELP = `relief                     the change in this folder, compared with your main branch
relief <link>              a pull request or merge request
relief <link to a project> everything that waits for review
relief serve               for a team
relief log                 who looked at what, as a table (csv)

  --base <branch>          compare with another branch
  --port <number>          3600
  --host <address>         127.0.0.1, or 0.0.0.0 for "serve"
  --no-open                do not open a browser`;
try {
  const { values: v, positionals: [what] } = parseArgs({ allowPositionals: true, options: { base: { type: 'string' }, port: { type: 'string' }, host: { type: 'string' }, 'no-open': { type: 'boolean' }, help: { type: 'boolean', short: 'h' } } }); if (v.help || what === 'help') { console.log(HELP); process.exit(0); }
  const [{ readConfig }, { linkOf, parseLink }] = await Promise.all([import('../src/config.js'), import('../site/lib/forge.js')]), s = readConfig(); if (v.port) s.port = Number(v.port); const serve = what === 'serve'; s.host = v.host ?? (s.host || (serve ? '0.0.0.0' : '127.0.0.1'));
  if (what === 'log') { const { createStore } = await import('../src/store.js'), q = x => (x == null ? '' : /[",\n]|^[=+\-@]/.test(String(x)) ? `"${/^[=+\-@]/.test(String(x)) ? "'" : ''}${String(x).replaceAll('"', '""')}"` : x); if (!existsSync(s.db)) throw new Error('Nobody looked at anything yet'); console.log('time,who,account,change,version,what,place'); for (const r of createStore(s.db).looked()) console.log([new Date(r.at).toISOString(), r.who, r.account, r.change, r.version, r.what, r.place].map(q).join(',')); process.exit(0); }
  const link = what && !serve ? parseLink(what) : null; if (what && !serve && !link) throw new Error(`"${what}" is not a link to a pull request.\n\n${HELP}`);
  if (/^(127\.|localhost)/.test(s.host)) for (const f of s.forges) if (!f.token && f.kind === 'github' && (!link || link.host === f.host)) f.token = await promisify(execFile)('gh', ['auth', 'token', '--hostname', f.host], { timeout: 4000 }).then(r => r.stdout.trim(), () => '');     // only for yourself, on your own computer
  const { createRelief } = await import('../src/server.js'), folder = what ? null : { dir: process.cwd(), base: v.base }, app = createRelief(s, { folder }); if (folder) { const { fromFolder } = await import('../src/git.js'), c = await fromFolder(folder.dir, { base: folder.base }); if (!c.files.length) { console.log(`Nothing changed since ${c.base}.`); process.exit(0); } }
  const at = await app.listen(), url = s.url || `http://${/^(0\.0\.0\.0|::)$/.test(s.host) ? 'localhost' : s.host}:${at.port}`, to = link ? link.number ? `${url}/map.html?pr=${encodeURIComponent(linkOf(link))}` : `${url}/sea.html?at=${encodeURIComponent(linkOf(link))}` : folder ? `${url}/map.html?here` : url; console.log(`\n  Relief  ${to}\n`); if (app.scout.name) console.log(`  ${app.scout.name} can fly ahead.`); if (link && !s.forges.some(f => f.host === link.host && f.token)) console.log(`  Without a key for ${link.host} it only sees public work, a few times an hour.`);
  if (!serve && !v['no-open'] && process.stdout.isTTY) { const [cmd, ...a] = process.platform === 'darwin' ? ['open', to] : process.platform === 'win32' ? ['rundll32', 'url.dll,FileProtocolHandler', to] : ['xdg-open', to]; spawn(cmd, a, { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); }
  let ending = false; for (const k of ['SIGINT', 'SIGTERM']) process.on(k, () => { if (ending) process.exit(0); ending = true; app.close().then(() => process.exit(0)); });
} catch (e) { console.error(e.message); process.exit(1); }
