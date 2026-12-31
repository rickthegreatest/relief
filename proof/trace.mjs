/**
 * Step 1 of the proof: which old change put in the lines that a later repair had to replace? (the SZZ method)
 *   git clone --bare --single-branch https://github.com/fastify/fastify.git
 *   node proof/trace.mjs fastify.git 260
 * Writes fastify.json, with every change that later needed a repair, and where the trouble was.
 */
import { execFile } from 'node:child_process'; import { writeFileSync } from 'node:fs'; import { promisify } from 'node:util';
import { hunks } from '../site/lib/diff.js'; import { repair } from '../site/lib/fix.js'; import { kindOf } from '../site/lib/read.js';
const run = promisify(execFile), repo = process.argv[2], most = +(process.argv[3] ?? 260), DAY = 86_400, git = async (...a) => (await run('git', ['-C', repo, ...a], { maxBuffer: 3e8 })).stdout;
const log = (await git('log', '--no-merges', '--first-parent', '-n', '6000', '--format=%H%x09%ct%x09%s')).trim().split('\n').map(l => { const [h, t, ...s] = l.split('\t'); return { h, t: +t, s: s.join('\t') }; }), when = new Map(log.map(c => [c.h, c])), fixes = log.filter(c => repair(c.s)).slice(0, most), bad = new Map(); let next = 0;
const work = async () => { while (next < fixes.length) { const f = fixes[next++]; let d; try { d = await git('diff', '-U0', '--no-renames', `${f.h}^`, f.h); } catch { continue; } const files = d.split(/^diff --git /m).slice(1); if (files.length > 12) continue;
  for (const t of files) {
    const p = /^--- a\/(.+)$/m.exec(t)?.[1]; if (!p || kindOf(p) !== 'code') continue;
    const gone = hunks(t.slice(t.indexOf('@@'))).flatMap(h => h.lines).filter(l => l.t === '-' && l.text.trim().length > 3 && !/^\s*(\/\/|#|\*|\/\*|import |from )/.test(l.text)).map(l => l.a); if (!gone.length || gone.length > 60) continue;
    let b; try { b = await git('blame', '--porcelain', ...gone.flatMap(n => ['-L', `${n},${n}`]), `${f.h}^`, '--', p); } catch { continue; } const names = new Map(); let cur;
    for (const l of b.split('\n')) { const m = /^([0-9a-f]{40}) (\d+) (\d+)/.exec(l); if (m) cur = m; else if (l.startsWith('filename ')) names.set(cur[1], l.slice(9)); else if (l[0] === '\t') { const c = when.get(cur[1]); if (!c || f.t - c.t > 500 * DAY || f.t - c.t < 3600) continue; const e = bad.get(c.h) ?? bad.set(c.h, { h: c.h, t: c.t, s: c.s, bugs: [] }).get(c.h); e.bugs.push({ p: names.get(cur[1]) ?? p, n: +cur[2], f: f.h, w: f.s }); } }
  } } };
await Promise.all([work(), work(), work()]); writeFileSync(repo.replace(/\/?$/, '').replace(/\.git$/, '.json'), JSON.stringify([...bad.values()])); console.log(repo, 'commits', log.length, 'repairs', fixes.length, 'changes that needed one', bad.size);
