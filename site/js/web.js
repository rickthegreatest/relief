/** Where a change comes from when there is no server: straight from the browser, for public work. The browser extension has its own version of this file. */
import { createForge } from '../lib/forge.js';
export async function fromWeb(l) {
  if (!/^(github|gitlab)\.com$/.test(l.host)) throw new Error('That is a private server. Run Well Spotted yourself to read it, or use the browser extension.');
  const f = createForge(l), c = await f.change(l.repo, l.number); return Object.assign(c, { late: () => f.history(c), said: () => f.said(c), grow: () => f.commits(c), whole: path => f.whole(c, path) });
}
