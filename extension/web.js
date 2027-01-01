/** In the extension a change comes from your own browser. This file takes the place of site/js/web.js. */
import { linkOf } from '../lib/forge.js';
import { keyFor } from '../../keys.js';
import { source } from '../../session.js';

const framed = typeof window !== 'undefined' && window.top !== window, by = framed ? location.ancestorOrigins?.[0] : null, leave = () => window.parent.postMessage('well-spotted:close', by);
if (framed) addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('lost')) leave(); });
export async function fromWeb(l) {
  /* another site can never put this page in a frame and let you press Send without knowing */
  if (framed && by !== `https://${l.host}`) throw new Error('This only opens on the site the change comes from.');
  const key = await keyFor(l.host), c = await source(l, key); return Object.assign(c, { ...(framed ? { leave } : {}), ...(key ? {} : { connect: () => chrome.runtime.sendMessage({ keys: linkOf(l) }) }) });
}
