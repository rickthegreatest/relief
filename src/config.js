/** Settings: one optional file, well-spotted.json. Every setting can also come from the environment: "forges" is WELL_SPOTTED_FORGES. */
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const str = v => typeof v === 'string', num = v => typeof v === 'number' && Number.isFinite(v) && v >= 0, yes = v => typeof v === 'boolean', list = v => Array.isArray(v), obj = v => !!v && typeof v === 'object' && !Array.isArray(v), or = (...f) => v => f.some(x => x(v)), url = v => str(v) && /^https?:\/\/[^\s/]+/.test(v);
const pattern = v => { if (!str(v)) return false; try { new RegExp(v); return true; } catch { return false; } };
/* name: [what is allowed, the value when nobody says anything, how to say what is allowed] */
export const SETTINGS = {
  port: [num, 3600, 'a number'], host: [str, '', 'an address'], url: [or(url, v => v === ''), '', 'your public web address'], proxy: [yes, false, 'true or false'], data: [str, '~/.well-spotted', 'a folder'],
  forges: [list, [], 'a list of { "at", "kind", "token" }'], only: [list, [], 'a list such as "github.com/acme/*"'], incidents: [pattern, '', 'a pattern such as "OPS-\\\\d+"'],
  login: [or(list, obj, str), null, 'github, gitlab, or the address of your sign-in service'], sessionHours: [num, 12, 'a number'], open: [yes, false, 'true or false'],
  buildKey: [v => str(v) && (!v || v.length >= 16), '', 'a long secret, 16 characters or more'],
  agents: [or(list, v => v === false), null, 'a list of agents, or false'], aiPerHour: [num, 300, 'a number'], keepDays: [num, 0, 'a number of days'], log: [v => ['text', 'json'].includes(v), 'text', 'text or json'],
};
const read = v => { try { return JSON.parse(v); } catch { return v; } };
/** "$NAME" becomes the value of NAME, so that secrets stay out of the file. */
const fill = (v, env, at) => {
  if (str(v)) { const m = /^\$([A-Z][A-Z0-9_]*)$/.exec(v); if (!m) return v; if (env[m[1]] === undefined) throw new Error(`"${at}" needs ${m[1]}, and that is not set`); return env[m[1]]; }
  if (list(v)) return v.map((x, i) => fill(x, env, `${at}[${i}]`)); if (obj(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x, env, `${at}.${k}`)])); return v;
};
export function readConfig(env = process.env, file = env.WELL_SPOTTED_CONFIG || (existsSync('well-spotted.json') ? 'well-spotted.json' : '')) {
  let raw = {}; if (file) { try { raw = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { throw new Error(`Cannot read ${file}: ${e.message}`); } if (!obj(raw)) throw new Error(`${file} must hold { ... }`); }
  for (const k of Object.keys(raw)) if (!Object.hasOwn(SETTINGS, k) && k !== '$schema') throw new Error(`Unknown setting "${k}" in ${file}. Choose from ${Object.keys(SETTINGS).join(', ')}`);
  const out = {}; for (const [k, [ok, normal, say]] of Object.entries(SETTINGS)) { const given = env[`WELL_SPOTTED_${k.replace(/[A-Z]/g, c => `_${c}`).toUpperCase()}`]; let v = given !== undefined && given !== '' ? (ok(given) && !/^\s*[[{]/.test(given) ? given : read(given)) : raw[k]; if (v === undefined || v === null) v = normal; else { v = fill(v, env, k); if (!ok(v)) throw new Error(`"${k}" should be ${say}`); } out[k] = v; }
  out.data = resolve(out.data.replace(/^~(?=$|\/)/, homedir())); out.db = join(out.data, 'well-spotted.db'); out.url = out.url.replace(/\/+$/, ''); out.login = out.login == null ? [] : (list(out.login) ? out.login : [out.login]).map(l => (str(l) ? { with: l } : l));
  if (out.login.length && !out.url) throw new Error('Signing in needs "url", the address people use for Well Spotted, such as https://spotted.example.com');
  out.forges = out.forges.map(f => { const at = str(f) ? { at: f } : f; if (!url(at.at)) throw new Error('Each of "forges" needs "at", such as https://github.example.com'); const u = new URL(at.at); return { host: u.host, kind: at.kind ?? (u.host.includes('gitlab') ? 'gitlab' : 'github'), api: at.api, token: at.token || '' }; });
  for (const [host, kind, keys] of [['github.com', 'github', ['GITHUB_TOKEN', 'GH_TOKEN']], ['gitlab.com', 'gitlab', ['GITLAB_TOKEN']]]) if (!out.forges.some(f => f.host === host)) out.forges.push({ host, kind, token: keys.map(k => env[k]).find(Boolean) ?? '' });
  return out;
}
