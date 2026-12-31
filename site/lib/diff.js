/** A unified diff as data. Works on `git diff` text and on what GitHub and GitLab send per file. */
const name = s => { s = s.trim(); if (s.startsWith('"')) { try { s = JSON.parse(s); } catch { s = s.slice(1, -1); } } return s === '/dev/null' ? null : s.replace(/^[ab]\//, ''); };

export function hunks(patch) {
  const out = []; let h = null, a = 0, b = 0;
  for (const l of patch.split('\n')) {
    const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@ ?(.*)$/.exec(l);
    if (m) { a = +m[1]; b = +m[3]; h = { head: m[5], left: +(m[2] ?? 1), right: +(m[4] ?? 1), lines: [] }; out.push(h); continue; }
    if (!h || l[0] === '\\' || (h.left <= 0 && h.right <= 0)) continue;
    const t = l[0] ?? ' ', text = l.slice(1).replace(/\r$/, '');
    if (t === '+') { h.lines.push({ t, text, b: b++ }); h.right--; } else if (t === '-') { h.lines.push({ t, text, a: a++ }); h.left--; } else { h.lines.push({ t: ' ', text, a: a++, b: b++ }); h.left--; h.right--; }
  }
  return out;
}
export function parseDiff(text) {
  const files = []; let f = null, body = [];
  const close = () => { if (f) { f.hunks = hunks(body.join('\n')); files.push(f); } f = null; body = []; };
  for (const l of text.split('\n')) {
    if (l.startsWith('diff --git ')) { close(); const m = /^diff --git (?:"?a\/(.+?)"?) (?:"?b\/(.+?)"?)$/.exec(l); f = { path: m?.[2] ?? '?', old: m?.[1] ?? null, status: 'modified', hunks: [] }; continue; }
    if (!f) continue; if (body.length || l.startsWith('@@ ')) { body.push(l); continue; }
    if (l.startsWith('new file')) f.status = 'added'; else if (l.startsWith('deleted file')) f.status = 'removed'; else if (l.startsWith('rename from ')) { f.status = 'renamed'; f.old = name(l.slice(12)); } else if (l.startsWith('rename to ')) f.path = name(l.slice(10)); else if (l.startsWith('--- ')) f.old = name(l.slice(4)) ?? f.old; else if (l.startsWith('+++ ')) f.path = name(l.slice(4)) ?? f.path; else if (/^(Binary files|GIT binary patch)/.test(l)) f.binary = true;
  }
  close(); return files;
}
export const fromGitHub = list => list.map(f => ({ path: f.filename, old: f.previous_filename ?? f.filename, status: f.status === 'removed' ? 'removed' : f.status === 'added' ? 'added' : f.status === 'renamed' ? 'renamed' : 'modified', hunks: hunks(f.patch ?? ''), binary: !f.patch && f.changes === 0 && f.status !== 'renamed', cut: !f.patch && f.changes > 0, changes: f.changes }));
export const fromGitLab = list => list.map(f => ({ path: f.new_path, old: f.old_path, status: f.new_file ? 'added' : f.deleted_file ? 'removed' : f.renamed_file ? 'renamed' : 'modified', hunks: hunks(f.diff ?? ''), cut: !!(f.too_large || f.collapsed) }));
