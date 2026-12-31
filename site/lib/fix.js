/** Is this commit a repair? Judged by its own words, so we can always show why we think so. */
const FIX = /^(\w+[:(/ ]\s*)?(hot-?fix|bug-?fix|fix(e[sd])?|repair|revert|rollback|roll back|regression)\b|\b(hot-?fix|fix(es|ed)?\s+(a |an |the )?(\w+\s+){0,4}(bug|issue|crash|race|leak|deadlock|regression|panic|error|hang|loss|corruption|vulnerab\w+|#\d+)|revert(s|ed)?\b|regression|incident|post-?mortem|outage|sev-?[0-3]\b|INC-?\d+|CVE-\d{4}-\d+|security fix|data loss)/i;
const SMALL = /\b(typo|spelling|lint|format(ting)?|prettier|whitespace|docs?|readme|comment|changelog|flaky|tests?|ci|build|deps?|dependenc\w+|types?|typings?|example|link|badge|release|version|warning)\b/i;
const LOUD = /\b(incident|post-?mortem|outage|hot-?fix|revert|rollback|sev-?[0-3]|INC-?\d+|CVE-\d{4}-\d+|data loss|security|production|urgent|emergency)\b/i;
/** null, 'fix', or 'incident' when the words say it hurt people. `more` is a pattern of your own, such as "OPS-\\d+". */
export function repair(title, more) { if (more && new RegExp(more, 'i').test(title)) return 'incident'; if (/^merge /i.test(title) || !FIX.test(title) || SMALL.test(title)) return null; return LOUD.test(title) ? 'incident' : 'fix'; }
/** "fix(refunds): stop paying twice (#212)" reads better as "Stop paying twice". */
export const plain = t => { const s = t.replace(/^(\w+)(\([^)]*\))?!?:\s*/, '').replace(/\s*\(#\d+\)\s*…?\s*$/, '').replace(/^revert\s+"(.+)"$/i, 'Undone: $1').trim(); return s ? s[0].toUpperCase() + s.slice(1) : t; };
