/**
 * Reads a change the way you see it yourself: with the login your browser already has, straight from GitHub or GitLab.
 * With a key it can do more: send your review, read the open conversations and what broke here before.
 */
import { parseDiff } from '../site/lib/diff.js';
import { blamed, createForge, mended, several, step, Stop, worth } from '../site/lib/forge.js';

const word = t => t.replace(/=\?utf-8\?([qb])\?([^?]*)\?=(\s+(?==\?))?/gi, (_, k, s) => { try { return k.toLowerCase() === 'b' ? new TextDecoder().decode(Uint8Array.from(atob(s), c => c.charCodeAt(0))) : decodeURIComponent(s.replace(/_/g, ' ').replace(/%/g, '=25').replace(/=([0-9A-F]{2})/gi, '%$1')); } catch { return s; } });
/** The commits of a pull request, from the text that GitHub gives when you put .patch behind its address. */
export function parsePatch(text) {
  return text.split(/^(?=From [0-9a-f]{40} Mon Sep 17 00:00:00 2001$)/m).filter(p => /^From [0-9a-f]{40} /.test(p)).map(p => {
    const end = p.indexOf('\n\n'), top = p.slice(0, end).replace(/\n[ \t]+/g, ' '), rest = p.slice(end + 2), of = k => word(new RegExp(`^${k}: (.*)$`, 'm').exec(top)?.[1] ?? ''), from = rest.search(/^diff --git /m), body = (from < 0 ? rest : rest.slice(0, from)).split(/^---$/m)[0];
    return step(p.slice(5, 45), of('Date'), of('From').replace(/\s*<[^>]*>\s*$/, '').replace(/^"(.*)"$/, '$1'), `${of('Subject').replace(/^\[PATCH[^\]]*\]\s*/, '')}\n\n${body}`, from < 0 ? [] : parseDiff(rest.slice(from)));
  });
}
/** A pull request on GitHub, from the pages you can open yourself. */
function pages(l, get) {
  const home = `https://${l.host}/${l.repo}`, pull = `${home}/pull/${l.number}`, way = p => p.split('/').map(encodeURIComponent).join('/');
  async function text(url, plain, accept) {
    let r; try { r = await get(url, { credentials: 'include', redirect: 'follow', ...(accept ? { headers: { accept } } : {}) }); } catch { throw new Stop(`Cannot reach ${l.host} from here.`, 502); }
    if (!r.ok) throw new Stop(r.status === 404 ? `Not found, or not yours to see. Are you signed in to ${l.host}?` : r.status === 429 ? `${l.host} wants a short break. Try again in a while.` : `${l.host} said: ${r.status}`, r.status);
    if (plain && !/^text\/plain/.test(r.headers.get('content-type') ?? '')) throw new Stop(`Sign in to ${l.host} first, then try again.`, 401); return r.text();
  }
  const sha = (html, name) => new RegExp(`"(?:${name})":"([0-9a-f]{40})"`).exec(html)?.[1] ?? null, files = async () => parseDiff(await text(`${pull}.diff`, true));
  return { files,
    async change() {
      const [list, html] = await Promise.all([files(), text(pull).catch(() => '')]), doc = new DOMParser().parseFromString(html.replace(/<(style|script|svg)\b[\s\S]*?<\/\1>/g, '').replace(/ style="[^"]*"/g, ''), 'text/html'), m = /^(.*) by (\S+) · Pull Request #\d+ · /s.exec(doc.title), box = doc.querySelector('.js-comment-body, .markdown-body');
      const body = box ? [...box.children].map(e => /^[OU]L$/.test(e.tagName) ? [...e.children].map(x => `- ${x.textContent.trim().replace(/\s+/g, ' ')}`).join('\n') : e.tagName === 'PRE' || e.querySelector('pre') ? `\`\`\`\n${e.textContent.trim()}\n\`\`\`` : e.textContent.trim()).join('\n\n') : '';
      return { commits: [], past: {}, scars: {}, outside: [], title: (m?.[1] ?? `${l.repo} #${l.number}`).trim(), body, repo: l.repo, number: l.number, url: pull, head: sha(html, 'headSha|headRefOid'), base: sha(html, 'baseSha|baseRefOid'), by: /\[bot\]$/.test(m?.[2] ?? '') ? m[2].replace('[bot]', '') : null, more: 0, files: list };
    },
    /** What broke here before, from the page that shows who wrote which line. Only used when its lines are exactly the old lines of this change. */
    async history(c) {
      const past = {}, scars = {}; if (c.base) await several(worth(c.files).slice(0, 8), 4, async f => { try {
        const p = way(f.old ?? f.path), [who, now] = await Promise.all([text(`${home}/blame/${c.base}/${p}`, false, 'application/json').then(JSON.parse), text(`${home}/raw/${c.base}/${p}`, true).then(t => t.split('\n'))]), b = Object.values(who.payload ?? {}).find(x => x?.blame)?.blame ?? who.payload?.blame;
        if (f.hunks.some(h => h.lines.some(x => x.a && (now[x.a - 1] ?? '').replace(/\r$/, '') !== x.text))) return;
        blamed(f, Object.values(b.ranges).map(r => { const k = b.commits[r.commitOid]; return { a: r.start, b: r.end, r: k && mended(k.oid, k.committedDate, k.message.split('\n')[0], []) }; }), past, scars);
      } catch { /* without it, then */ } }); return { past, scars };
    },
    commits: async () => parsePatch(await text(`${pull}.patch`, true)).slice(-40),
    whole: async (c, path) => { if (!c.head) throw new Stop('GitHub does not say which version this is, so there is no more to show.', 404); return (await text(`${home}/raw/${c.head}/${way(path)}`, true)).split('\n').slice(0, 20_000); },
  };
}
const signed = get => (u, o = {}) => get(u, { ...o, credentials: 'include' }), TOO_BIG = s => s === 406 || s >= 500;
/** One change, by the best way in: your key if you gave one, otherwise the login of your browser. `light` leaves out what only the landscape needs. */
export async function source(l, key, { light = false, get = (...a) => fetch(...a) } = {}) {
  if (l.kind === 'github' && !key) {
    const p = pages(l, get); try { if (light) return { files: await p.files() }; const c = await p.change(); return Object.assign(c, { late: () => p.history(c), grow: () => p.commits(), whole: path => p.whole(c, path) }); }
    catch (e) { if (!TOO_BIG(e.status) || l.host !== 'github.com') throw e; }          // a very big change has no plain text, but the open door for public work still gives a large part
  }
  const f = createForge({ ...l, token: key || undefined, get: key || l.kind === 'github' ? get : signed(get) });
  const c = await f.change(l.repo, l.number).catch(e => { throw e.status === 404 || e.status === 401 ? new Stop(key ? 'Your key does not open this. Make a new one, or forget it.' : `Not found, or not yours to see. Are you signed in to ${l.host}?`, e.status) : e; });
  return Object.assign(c, { ...(key || l.kind === 'gitlab' ? { late: () => f.history(c), said: () => f.said(c) } : {}), grow: () => f.commits(c), whole: path => f.whole(c, path), ...(key ? { send: r => f.review(c, r) } : {}) });
}
