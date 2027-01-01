/** Counts the places that need a close look, so that the button can say it, and opens the door on your own GitHub or GitLab. */
import { linkOf, parseLink } from '../site/lib/forge.js';
import { levelOf, open } from '../site/js/change.js';
import { keyFor } from './keys.js';
import { source } from './session.js';

chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
const FRESH = 60_000, busy = new Map(), keysPage = host => chrome.tabs.create({ url: chrome.runtime.getURL(`key.html${host ? `?host=${encodeURIComponent(host)}` : ''}`) }), mapPage = l => chrome.tabs.create({ url: chrome.runtime.getURL(`site/map.html?pr=${encodeURIComponent(linkOf(l))}`) });
async function count(l) {
  const id = `n:${linkOf(l)}`, had = (await chrome.storage.session.get(id))[id]; if (had && Date.now() - had.at < FRESH) return had.close;
  const key = await keyFor(l.host), raw = await source(l, key, { light: true }); if (key) Object.assign(raw, await raw.late().catch(() => null));
  const c = open({ past: {}, scars: {}, commits: [], ...raw }), close = c.route.filter(x => levelOf(c.spot.get(x)) === 'close').length; await chrome.storage.session.set({ [id]: { at: Date.now(), close } }); return close;
}
chrome.runtime.onMessage.addListener((m, from, answer) => {
  const l = parseLink(m?.count ?? m?.open ?? m?.keys); if (!l?.number || from.id !== chrome.runtime.id) return; if (m.keys) { keysPage(l.host); return; }
  if (!from.url || new URL(from.url).host !== l.host) return;                       // a page may only ask about its own site
  if (m.open) { mapPage(l); return; } const k = linkOf(l); if (!busy.has(k)) busy.set(k, count(l).finally(() => busy.delete(k))); busy.get(k).then(close => answer({ close }), e => answer({ error: e.message })); return true;
});
/** The button in the toolbar. On a server of your own company it first asks whether it may read there. */
chrome.action.onClicked.addListener(async tab => {
  const l = parseLink(tab.url ?? ''); if (!l?.number || !tab.url.startsWith('https://')) return keysPage(); if (/^(github|gitlab)\.com$/.test(l.host)) { await chrome.tabs.sendMessage(tab.id, { toggle: true }).catch(() => mapPage(l)); return; }
  const origins = [`https://${l.host}/*`, ...(l.host.endsWith('.ghe.com') ? [`https://api.${l.host}/*`] : [])]; if (!await chrome.permissions.request({ origins })) return;
  const has = await chrome.scripting.getRegisteredContentScripts({ ids: [l.host] }); if (!has.length) await chrome.scripting.registerContentScripts([{ id: l.host, matches: [origins[0]], js: ['page.js'], runAt: 'document_idle' }]); await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['page.js'] }).catch(() => {}); mapPage(l);
});
