/** The answer in words, for where people already are: under the pull request, or in a terminal. */
import { createHash } from 'node:crypto';
import { open, levelOf, partOf } from '../site/js/change.js';
import { linkOf } from '../site/lib/forge.js';

export const MARK = '<!-- well-spotted -->';
const say = t => String(t).replace(/[\r\n]+/g, ' ').replace(/[<>|[\]`*_\\]/g, c => `\\${c}`), code = t => `\`${String(t).replaceAll('`', "'")}\``;
/** Straight to the line, in the pull request itself. */
const at = (l, s, c) => l.kind === 'gitlab' ? `https://${l.host}/${l.repo}/-/blob/${c.head}/${s.path.split('/').map(encodeURIComponent).join('/')}#L${s.line}` : `${linkOf(l)}/files#diff-${createHash('sha256').update(s.path).digest('hex')}${s.lines.some(x => x.t === '+') ? 'R' : 'L'}${s.lines.find(x => x.t === '+')?.b ?? s.line}`;
const reasons = s => [...new Set([...(s.scar ? [`${s.scar.gone ? 'Takes out an old fix' : 'Right next to an old fix'}: ${s.scar.title}`] : []), ...s.why.filter(w => !/^(undo|beside)$/.test(w.kind)).map(w => /^(bare|before|shape)$/.test(w.kind) && w.more ? `${w.say} (${w.more})` : w.say)])].slice(0, 3);
export function report(raw, link, { url } = {}) {
  const c = open(raw), of = l => c.route.map(id => c.spot.get(id)).filter(s => levelOf(s) === l), close = of('close'), over = of('over'), rest = of('skim').length, many = (n, t) => `${n} ${t}${n === 1 ? '' : 's'}`;
  const row = s => { const name = `${partOf(s) ? `${partOf(s)} in ` : ''}${s.path}`, why = reasons(s).map(say).join(' · '); return `- [${code(name)}](${at(link, s, raw)})${why ? `<br>${why}` : ''}`; };
  const more = (l, n) => [...l.slice(0, n).map(row), ...(l.length > n ? [`- and ${l.length - n} more`] : [])].join('\n');
  return `${[MARK, `### ${close.length ? `${many(close.length, 'place')} ${close.length === 1 ? 'needs' : 'need'} a close look` : over.length ? 'No strong warning signs' : 'No warning signs found'}`, close.length ? more(close, 12) : 'Rules don’t see everything, so still give it a look.',
    over.length ? `<details><summary>Look over ${many(over.length, 'more place')}</summary>\n\n${more(over, 30)}\n\n</details>` : null, rest ? `${many(rest, 'other place')} ${rest === 1 ? 'shows' : 'show'} few warning signs. Trouble can hide there too: this never means that a change is safe.` : null, raw.more ? `${many(raw.more, 'file')} did not fit in here.` : null,
    url ? `[Read it in Well Spotted](${url}/map.html?pr=${encodeURIComponent(linkOf(link))})` : `Read it as a landscape: \`npx github:rickthegreatest/well-spotted ${linkOf(link)}\``].filter(Boolean).join('\n\n')}\n`;
}
/** What stands out, each at its own line in the new version of a file. What was only taken out has no line any more, so it points at what stands there now. */
export function signs(raw, most = 10) {
  const c = open(raw), out = []; for (const id of c.route) { const s = c.spot.get(id); if (levelOf(s) !== 'close' || s.kind === 'image') continue; const w = s.why.find(w => w.side === '+' && s.lines.some(l => l.b === w.line && l.t === '+')), line = w?.line ?? (s.lines.find(l => l.t === '+') ?? s.lines.find(l => l.b))?.b; if (line) out.push({ path: s.path, line, title: `Read closely${partOf(s) ? `: ${partOf(s)}` : ''}`, say: reasons(s).join(' · ') || 'This stands out' }); } return { all: out.length, list: out.slice(0, most) };
}
/** The same words for a terminal. */
export const plainly = t => t.replace(MARK, '').replace(/^### /gm, '').replace(/<\/?details>/g, '').replace(/<summary>(.*?)<\/summary>/g, '$1').replace(/<br>/g, '\n  ').replace(/\[`([^`]+)`\]\([^)]*\)/g, '$1').replace(/\\([<>|[\]`*_\\])/g, '$1').replace(/`/g, '').replace(/\n{3,}/g, '\n\n').trim();
