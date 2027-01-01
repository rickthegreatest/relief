/** One page, one thing: give a key, or forget it. */
import { createForge } from '../site/lib/forge.js';
import { $, fill, h, icon, toast } from '../site/js/kit.js';
import { hosts, keyFor, setKey } from './keys.js';

let host = new URLSearchParams(location.search).get('host') || 'github.com'; const main = $('main'), lab = h => /gitlab/.test(h);
const make = at => lab(at) ? `https://${at}/-/user_settings/personal_access_tokens?name=Well+Spotted&description=Read+merge+requests+and+send+my+reviews&scopes=api` : `https://${at}/settings/personal-access-tokens/new?name=Well+Spotted&description=Read+pull+requests+and+send+my+reviews&contents=read&pull_requests=write&statuses=read`;
/** Who does this key belong to? */
async function owner(at, key) { const l = { kind: lab(at) ? 'gitlab' : 'github', host: at }, api = l.kind === 'gitlab' ? `https://${at}/api/v4/user` : at === 'github.com' ? 'https://api.github.com/user' : at.endsWith('.ghe.com') ? `https://api.${at}/user` : `https://${at}/api/v3/user`, r = await fetch(api, { headers: { authorization: `Bearer ${key}` }, credentials: 'omit' }).catch(() => { throw new Error(`Cannot reach ${at} from here.`); }); if (!r.ok) throw new Error(r.status === 401 ? `${at} does not know this key. Did you copy all of it?` : `${at} said: ${r.status}`); const j = await r.json(); return j.login ?? j.username; }
async function draw() {
  const key = await keyFor(host), mine = key ? await owner(host, key).catch(e => e) : null, all = [...new Set(['github.com', 'gitlab.com', ...await hosts(), host])];
  const box = h('input', { type: 'password', placeholder: 'Paste your key', 'aria-label': 'Your key', autocomplete: 'off', spellcheck: 'false' });
  fill(main, h('h1', h('img', { src: './site/favicon.svg', alt: '' }), 'Your key'), h('p.lead', 'Well Spotted works without a key: it reads what you can open yourself. With a key it also does this:'),
    h('ul', ['Sends your review straight to the author', 'Shows the conversations that are still open', 'Tells you when the build fails'].map(t => h('li', icon('done', 22), t))),
    h('div.tabs', all.map(x => h('button', { 'aria-pressed': String(x === host), onclick: () => { host = x; draw(); } }, x))),
    key ? h('div.box', h('div.have', h('p', mine instanceof Error ? mine.message : [`Connected to ${host} as `, h('strong', mine), '.']), h('button.btn', { onclick: async () => { await setKey(host, ''); toast('Forgotten.'); draw(); } }, 'Forget this key')))
      : h('div.box', h('ol', h('li', h('span', 'Make a key. The right boxes are already filled in.'), h('a.btn', { href: make(host), target: '_blank', rel: 'noopener' }, `Open ${host}`, icon('out', 17))), lab(host) ? null : h('li', h('span', 'There, choose who owns the project, and “All repositories”.')), h('li', h('span', 'Copy the key and paste it here.'))),
        h('form', { onsubmit: async e => { e.preventDefault(); const k = box.value.trim(), b = $('button', e.currentTarget); if (!k) return box.focus(); b.disabled = true; try { const who = await owner(host, k); await setKey(host, k); toast(`Connected as ${who}.`); draw(); } catch (x) { toast(x.message, true); b.disabled = false; } } }, box, h('button.btn.main', 'Connect'))),
    h('p', `Your key stays in this browser, and only ever goes to ${host}. Nothing is sent until you press Send.`));
}
draw();
