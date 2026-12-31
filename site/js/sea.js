/** Everything that waits for review, as islands on one sea. The one that needs a person most lies in the middle. */
import { createForge, linkOf, parseLink } from '../lib/forge.js';
import { read } from '../lib/read.js';
import { sea } from '../lib/land.js';
import { $, h, icon, keep, short } from './kit.js';
import { createLand } from './land3d.js';

const at = parseLink(new URLSearchParams(location.search).get('at')), panel = $('.panel'), tags = $('#tags'), phone = matchMedia('(max-width: 820px)'); let land, isles = [];
const ago = t => { const d = Math.floor((Date.now() / 1000 - t) / 86400); return d < 1 ? 'today' : d === 1 ? 'yesterday' : d < 60 ? `${d} days` : `${Math.round(d / 30)} months`; };
const show = (...x) => { panel.replaceChildren(...x.flat().filter(Boolean)); panel.hidden = false; document.body.classList.add('open'); fit(); }, fit = () => { if (!land) return; const r = panel.getBoundingClientRect(); land.inset(phone.matches ? { right: 0, top: 50, bottom: innerHeight - r.top } : { right: innerWidth - r.left, top: 40, bottom: 0 }); }; addEventListener('resize', fit);
start().catch(e => { $('.what').replaceChildren(h('strong', 'No sea')); show(h('div.stop', h('h2', 'Nothing to show'), h('p', e.message), h('a.btn.main', { href: './' }, 'Try another'))); });
async function start() {
  $('.logo').append(h('img', { src: './favicon.svg', alt: '', width: 30, height: 30 }), 'Relief'); if (!at) throw new Error('That does not look like a project.'); const link = linkOf({ ...at, number: null }); land = createLand($('#land'), { look: keep.get('look', 'night') }); document.documentElement.dataset.look = land ? keep.get('look', 'night') : 'night'; document.body.classList.toggle('flat', !land); $('.what').append(h('strong', at.repo), h('span.soft', 'Looking for open changes…'));
  const server = await fetch('./api/me').then(r => r.ok && /json/.test(r.headers.get('content-type')) ? r.json() : null).catch(() => null); if (server?.signIn) { location.href = `./sign-in?to=${encodeURIComponent(location.pathname + location.search)}`; return; }
  let list; if (server) { const r = await fetch(`./api/sea?link=${encodeURIComponent(link)}`), j = await r.json(); if (!r.ok) throw new Error(j.error); list = j.list; } else list = await createForge(at).waiting(at.repo, 8); if (!list.length) throw new Error('No open changes. Enjoy the calm.');
  isles = list.map(p => ({ ...p, map: read(p.files) })).map(p => ({ ...p, hot: [...p.map.spots].sort((a, b) => b.heat - a.heat)[0], peaks: p.map.sum.peaks })).sort((a, b) => b.hot.heat - a.hot.heat || b.peaks - a.peaks); $('.what .soft').textContent = `${isles.length} waiting for a person`; document.title = `${at.repo} · Relief`;
  const go = n => { location.href = `./map.html?pr=${encodeURIComponent(linkOf({ ...at, number: isles[n].number }))}`; }, world = sea(isles.map(p => p.map)), look = n => land?.fly({ x: world.isles[n].x, z: world.isles[n].z, dist: 74, el: .7 }, 1100);
  show(h('div.where', h('h2', 'Where to start'), h('p.soft', 'Hottest first')), h('ol.isles', isles.map((p, n) => h('li', h('button.row', { onclick: () => go(n), onpointerenter: () => { land?.wave(world.hills.find(x => x.n === n).id, .7); }, onfocus: () => look(n) }, h('i', { style: { '--n': p.hot.heat / 100 } }), h('span', h('strong', p.title), h('span.soft', `#${p.number} · ${p.who} · ${ago(p.when)}${p.hot.heat >= 45 ? ` · ${p.hot.why[0]?.say.toLowerCase() ?? ''} in ${short(p.hot.path)}` : ''}`)), icon('next', 18))))));
  if (!land) return; land.show(world.hills, { edge: false, ms: 1700 }); land.fly({ ...land.HOME, z: 1, dist: 122 }, 2400); land.onclick = id => id && go(+id.split('/')[0]); land.onhover = id => { $('#land').style.cursor = id ? 'pointer' : 'grab'; }; tags.replaceChildren(...isles.slice(0, phone.matches ? 4 : 10).map((p, n) => h('button.tag.hot', { onclick: () => go(n), tabindex: -1 }, h('span', `#${p.number}`))));
  const top = isles.map((_, n) => world.hills.find(x => x.n === n).id); land.onframe = () => [...tags.children].forEach((el, n) => { const p = land.place(top[n], 1.4); el.style.transform = `translate(${p.x}px,${p.y}px)`; el.style.visibility = p.front ? 'visible' : 'hidden'; }); window.ready = true;
}
