/** Where everything lies on the map. Chapters become ranges, spots become hills. The same change always gives the same land. */
export const SIZE = 100, GRID = 256;
export const seeded = n => () => { n |= 0; n = n + 0x6d2b79f5 | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export function lay(change) {
  const at = new Map(change.spots.map(s => [s.id, s])), hills = [];
  /* the first chapter in the middle, the others around it in reading order, so the path through the land never crosses itself much */
  const ranges = change.chapters.map(c => { const list = c.spots.map(id => at.get(id)); return { c, list, r: Math.sqrt(list.reduce((n, s) => n + wide(s) ** 2, 0)) * 1.12, x: 0, z: 0 }; }), round = ranges.slice(1), total = round.reduce((n, g) => n + g.r, 0) || 1; let a = -2.5;
  round.forEach((g, i) => { const part = g.r / total * Math.PI * 2 * (round.length < 3 ? .5 : 1), d = ranges[0].r + g.r + 1.5; a += part / 2; g.x = Math.cos(a) * d * 1.3; g.z = Math.sin(a) * d * .86; a += part / 2; });
  /* inside a chapter: a spiral, also in reading order */
  ranges.forEach((g, n) => { const from = Math.atan2(-g.z, -g.x) + .6; let t = from, i = 0; for (const s of g.list) { const e = g.list.length === 1 ? 0 : g.r * .8 * Math.sqrt((g.list.length - i - .3) / g.list.length), r = wide(s); hills.push({ id: s.id, n, heat: s.heat / 100, r, h: tall(s), x: g.x + Math.cos(t) * e * 1.3, z: g.z + Math.sin(t) * e * .82 }); t += Math.min(1.9, r * 1.8 / Math.max(e, 2)); i++; } });
  const turns = Math.min(160, Math.ceil(3e7 / hills.length ** 2)); for (let k = 0; k < turns; k++) { for (let i = 0; i < hills.length; i++) { const a = hills[i], g = ranges[a.n]; a.x += (g.x - a.x) * .012; a.z += (g.z - a.z) * .012; for (let j = i + 1; j < hills.length; j++) { const b = hills[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || .01, want = (a.r + b.r) * (a.n === b.n ? .8 : 1.12); if (d < want) { const p = (want - d) / d * .25; a.x -= dx * p; a.z -= dz * p; b.x += dx * p; b.z += dz * p; } } } }
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; hills.forEach(p => { x0 = Math.min(x0, p.x - p.r); x1 = Math.max(x1, p.x + p.r); z0 = Math.min(z0, p.z - p.r); z1 = Math.max(z1, p.z + p.r); }); const k = Math.min(1.9, 78 / Math.max(x1 - x0, 1), 58 / Math.max(z1 - z0, 1)); hills.forEach(p => { p.x = (p.x - (x0 + x1) / 2) * k; p.z = (p.z - (z0 + z1) / 2) * k; p.r *= k; p.h *= Math.min(1.25, .7 + k * .36); }); return hills;
}
/** Many changes on one sea: every change becomes a small island, the one that needs a person most in the middle. */
export function sea(changes) {
  const out = [], G = Math.PI * (3 - Math.sqrt(5)), isles = changes.map((c, i) => { const top = [...c.spots].sort((a, b) => b.heat - a.heat).slice(0, 14), size = Math.min(1, .42 + Math.sqrt(c.sum.add + c.sum.del) / 62); return { c, top, r: 4.2 + size * 6.4, x: Math.cos(i * G) * 9.5 * Math.sqrt(i) * 1.25, z: Math.sin(i * G) * 9.5 * Math.sqrt(i) * .9 }; });
  for (let k = 0; k < 200; k++) for (let i = 0; i < isles.length; i++) { const a = isles[i]; a.x *= .996; a.z *= .996; for (let j = i + 1; j < isles.length; j++) { const b = isles[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || .01, want = (a.r + b.r) * 1.42; if (d < want) { const p = (want - d) / d * .3; a.x -= dx * p; a.z -= dz * p; b.x += dx * p; b.z += dz * p; } } }
  const far = Math.max(1, ...isles.map(o => Math.max((Math.abs(o.x) + o.r) / 45, (Math.abs(o.z) + o.r) / 40))); isles.forEach((o, n) => { o.x /= far; o.z /= far; o.r /= far; o.top.forEach((s, i) => { const e = i ? o.r * .62 * Math.sqrt(i / o.top.length) : 0, a = i * G + n; out.push({ id: `${n}/${s.id}`, n, heat: s.heat / 100, r: o.r * (.24 + .13 * Math.min(1, wide(s) / 8)), h: tall(s) * Math.min(1, o.r / 9) * .92, x: o.x + Math.cos(a) * e, z: o.z + Math.sin(a) * e }); }); }); return { hills: out, isles };
}
const wide = s => s.quiet ? 2.4 : Math.min(8.5, 2.6 + Math.sqrt(s.add + s.del) * .6), tall = s => .5 + (s.heat / 100) ** 1.35 * 17;

/* gentle noise, so that hills look like land and not like eggs */
const h2 = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263); n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; }, mix = (a, b, t) => a + (b - a) * t;
export const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return mix(mix(h2(i, j), h2(i + 1, j), a), mix(h2(i, j + 1), h2(i + 1, j + 1), a), b); };
export const rough = (x, y) => noise(x, y) * .5 + noise(x * 2.03 + 7, y * 2.03) * .25 + noise(x * 4.1, y * 4.1 + 3) * .125 + noise(x * 8.3 + 1, y * 8.3) * .0625;
/**
 * The whole land as one grid with four values per place: height, glow (hot and not looked at yet), calm (looked at), crack (it broke here before).
 * `state(id)` gives { grow, seen, crack, glow } for a hill, all from 0 to 1.
 */
export function fields(hills, state, { edge = true } = {}) {
  const n = GRID * GRID, H = new Float32Array(n), near = new Float32Array(n), out = new Float32Array(n * 4), step = SIZE / (GRID - 1), cell = v => clamp(Math.round((v + SIZE / 2) / step), 0, GRID - 1);
  hills.forEach((p, q) => {
    const st = state(p.id), grow = st.grow ?? 1, seen = st.seen ?? 0, big = p.r * 3.1 + (edge ? 5 : 1.5), s = p.r * (p.h > 6 ? .84 : 1), top = p.h * grow * (1 - seen * .22), hot = (st.glow ?? p.heat) * (1 - seen) * grow, calm = seen * grow, crack = (st.crack ?? 0) * grow * (1 - seen * .7), steep = Math.min(1, p.h / 7), sx = q * 3.7, wet = (st.land ?? 1) / (big * big);
    for (let j = cell(p.z - big), j1 = cell(p.z + big), i1 = cell(p.x + big); j <= j1; j++) for (let i = cell(p.x - big); i <= i1; i++) {
      const x = i * step - SIZE / 2, z = j * step - SIZE / 2, k = j * GRID + i, w = ROUGH[k] * p.r * .9, dx = x - p.x + w, dz = z - p.z - w, e2 = dx * dx + dz * dz, c = 1 - e2 * wet; if (c > 0) near[k] += c * c * c;
      const d2 = e2 / (s * s); if (d2 > 12) continue; const d = Math.sqrt(d2), u = d > .02 ? 1 / (d * s) : 0, gully = noise(dx * u * 3.1 + sx + 40, dz * u * 3.1 + d * .7 + 40) * .7 + noise(dx * u * 6.5 + sx, dz * u * 6.5 + d + 9) * .3;
      const flank = Math.min(1, d * 1.7) * steep, shape = Math.exp(-d2 * .8) * .7 + Math.exp(-d * 1.4) * .3, v = top * shape * (1 - flank * .46 * gully), o = H[k], close = Math.exp(-d2 * .95), at = k * 4;
      H[k] = Math.max(o, v) + Math.min(o, v) * .28; out[at + 1] = Math.max(out[at + 1], hot * close * (1 + flank * (gully - .42) * 1.25)); out[at + 2] = Math.max(out[at + 2], calm * Math.min(1, close * 1.7)); out[at + 3] = Math.max(out[at + 3], crack * Math.exp(-d2 * .5));
    }
  });
  for (let k = 0; k < n; k++) { const u = GROUND[k], shore = near[k] + (u - .47) * .34 - EDGE[k], c = clamp((shore - .03) / .22, 0, 1), soft = c * c * (3 - 2 * c); out[k * 4] = H[k] * (.84 + u * .34) * Math.min(1, soft * 1.5) + (.55 + u * 1.5) * soft - 1.5 * (1 - soft) * clamp(1 - shore * 2, .25, 1); }
  return out;
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ROUGH = new Float32Array(GRID * GRID), GROUND = new Float32Array(GRID * GRID), EDGE = new Float32Array(GRID * GRID);
for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { const step = SIZE / (GRID - 1), x = i * step - SIZE / 2, z = j * step - SIZE / 2, k = j * GRID + i; ROUGH[k] = rough(x * .16 + 5, z * .16) - .47; GROUND[k] = rough(x * .11 + 20, z * .11); EDGE[k] = clamp((Math.max(Math.abs(x), Math.abs(z)) - 40) / 7, 0, 2); }
/** Height at any place; `grid` as made by fields(). */
export const heightAt = (grid, x, z) => { const s = (GRID - 1) / SIZE, i = Math.min(GRID - 1.001, Math.max(0, (x + SIZE / 2) * s)), j = Math.min(GRID - 1.001, Math.max(0, (z + SIZE / 2) * s)), a = Math.floor(i), b = Math.floor(j), g = (u, v) => grid[(v * GRID + u) * 4]; return mix(mix(g(a, b), g(a + 1, b), i - a), mix(g(a, b + 1), g(a + 1, b + 1), i - a), j - b); };
