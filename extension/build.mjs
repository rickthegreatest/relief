/** Puts the browser extension together: the same site, minus what only the website needs, plus the files in this folder. `node extension/build.mjs [folder]` */
import { execFileSync } from 'node:child_process'; import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { dirname, join, resolve } from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..');
export function build(out) {
  rmSync(out, { recursive: true, force: true }); mkdirSync(join(out, 'site/js'), { recursive: true }); const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')), put = (f, t) => writeFileSync(join(out, f), t), get = f => readFileSync(join(root, f), 'utf8');
  for (const f of ['lib', 'vendor', 'style.css', 'favicon.svg', 'atkinson.woff2', 'atkinson-ext.woff2', 'atkinson-OFL.txt', ...['app', 'change', 'kit', 'land3d', 'look'].map(n => `js/${n}.js`), 'maps/refunds.json']) cpSync(join(root, 'site', f), join(out, 'site', f), { recursive: true });
  for (const f of ['session.js', 'keys.js', 'worker.js', 'key.js']) put(f, get(`extension/${f}`).replaceAll("'../site/", "'./site/")); for (const f of ['page.js', 'key.html', 'key.css', 'icons']) cpSync(join(here, f), join(out, f), { recursive: true }); cpSync(join(root, 'LICENSE'), join(out, 'LICENSE'));
  put('site/js/web.js', get('extension/web.js')); put('manifest.json', JSON.stringify({ ...JSON.parse(get('extension/manifest.json')), version }, null, 2));
  /* your own GitHub or GitLab can be anywhere, and the browser only lets the extension in where you said yes */
  const swap = (t, a, b) => { if (!t.includes(a)) throw new Error(`site/map.html no longer has ${a}`); return t.replace(a, b); }; put('site/map.html', swap(swap(get('site/map.html'), "connect-src 'self' https://api.github.com https://gitlab.com", "connect-src 'self' https:"), 'class="logo" href="./" aria-label="Well Spotted, home"', 'class="logo" href="https://github.com/rickthegreatest/well-spotted" target="_blank" rel="noopener" aria-label="Well Spotted"'));
  return version;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) { const out = resolve(process.argv[2] ?? join(here, 'dist')), v = build(out), zip = `${out}.zip`; rmSync(zip, { force: true }); execFileSync('zip', ['-qrX', zip, '.'], { cwd: out }); console.log(`Well Spotted ${v}\n  folder  ${out}\n  store   ${zip}`); }
