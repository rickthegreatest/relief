/** A review as text: to paste, to send, or for the AI that has to fix it. The same words everywhere. */
export const VERDICT = { approve: 'Approved', comment: 'Comments', changes: 'Please change this first' };
/** Code that you propose stands between these marks, the way GitHub and GitLab write it. */
const PROPOSED = /\n*```suggestion[^\n]*\n([\s\S]*?)\n?```\s*$/;
export const propose = (text, code) => `${text.trim()}\n\n\`\`\`suggestion\n${code}\n\`\`\``.trim();
export const proposed = text => { const m = PROPOSED.exec(text); return m ? { text: text.slice(0, m.index).trim(), code: m[1] } : { text, code: null }; };

export function letter({ verdict, words = '', record = '', notes = [], title = '' }) {
  const out = [`# ${VERDICT[verdict] ?? VERDICT.comment}${title ? `: ${title}` : ''}`]; if (words.trim()) out.push(words.trim());
  for (const n of notes) { const p = proposed(n.text), code = n.code?.trim(); out.push([`## ${n.path}, ${n.loose ? 'a line that changed since' : `${n.side === 'LEFT' ? 'removed line' : 'line'} ${n.line}`}`, code ? `\`${code.replaceAll('`', "'").slice(0, 300)}\`` : null, p.text || null, p.code !== null ? `Change it to:\n\`\`\`\n${p.code}\n\`\`\`` : null].filter(Boolean).join('\n')); }
  if (record) out.push(`---\n${record}`); return `${out.join('\n\n')}\n`;
}
