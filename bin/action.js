#!/usr/bin/env node
/** Runs in GitHub Actions, on every pull request: one comment that says where to look, and that stays up to date. */
import { appendFileSync, readFileSync } from 'node:fs';
import { createForge } from '../site/lib/forge.js'; import { tested } from '../src/git.js'; import { report } from '../src/report.js';
const { env } = process, input = n => env[`INPUT_${n.toUpperCase()}`]?.trim() ?? '';
try {
  const e = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8')), number = e.pull_request?.number ?? e.number; if (!number) { console.log('This is not a pull request, so there is nothing to do.'); process.exit(0); }
  const host = new URL(env.GITHUB_SERVER_URL ?? 'https://github.com').host, link = { kind: 'github', host, repo: env.GITHUB_REPOSITORY, number }, f = createForge({ ...link, api: env.GITHUB_API_URL, token: input('token'), incidents: input('incidents') || undefined, agent: 'relief' });
  const c = await f.change(link.repo, number); Object.assign(c, await f.history(c).catch(() => ({}))); c.cover = await tested(env.GITHUB_WORKSPACE ?? process.cwd(), c.files, input('coverage') || undefined).catch(x => { console.log(`::warning::${x.message}`); return {}; });
  const text = report(c, link, { url: input('url').replace(/\/+$/, '') || null }); if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, text);
  /* a pull request from a fork gets a key that may only read. Then the answer is in the summary of the run */
  await f.remark(c, text).then(u => console.log(u), x => console.log(`::notice::Could not write under the pull request (${x.message}). The answer is in the summary of this run.`));
} catch (e) { console.log(`::error::${e.message}`); process.exitCode = 1; }
