/** Builds a small made-up shop with a real git history, and draws the map of one change to it. Run: node demo/make.mjs */
import { execFileSync } from 'node:child_process'; import { mkdtempSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url'; import { fromFolder, whole } from '../src/git.js';
const dir = mkdtempSync(join(tmpdir(), 'well-spotted-demo-')), out = join(dirname(fileURLToPath(import.meta.url)), '../site/maps/refunds.json');
const env = (who, when) => ({ PATH: process.env.PATH, HOME: dir, GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: who, GIT_AUTHOR_EMAIL: 'team@example.com', GIT_COMMITTER_NAME: who, GIT_COMMITTER_EMAIL: 'team@example.com', GIT_AUTHOR_DATE: when, GIT_COMMITTER_DATE: when });
const git = (e, ...a) => execFileSync('git', ['-C', dir, ...a], { env: e, stdio: ['ignore', 'pipe', 'inherit'] }).toString(), tree = {};
const save = (who, when, message, files) => { for (const [p, v] of Object.entries(files)) { const f = join(dir, p); if (v === null) { rmSync(f); delete tree[p]; continue; } const t = typeof v === 'function' ? v(tree[p]) : v; if (t === tree[p]) throw new Error(`nothing changed in ${p}`); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, t.replace(/^\n/, '')); tree[p] = t.replace(/^\n/, ''); } git(env(who, when), 'add', '-A'); git(env(who, when), 'commit', '-q', '-m', message); };
const swap = (...pairs) => t => { for (const [a, b] of pairs) { if (!t.includes(a)) throw new Error(`not found: ${a}`); t = t.replace(a, b); } return t; };
const lock = n => `${JSON.stringify({ name: 'harbor', lockfileVersion: 3, packages: Object.fromEntries(Array.from({ length: n }, (_, i) => [`node_modules/part-${i}`, { version: `1.${i}.0`, integrity: `sha512-${(i * 7919 + n).toString(36).repeat(6)}` }])) }, null, 2)}\n`;
const words = (l, more = {}) => `${JSON.stringify({ order: { title: l[0], paid: l[1], sent: l[2], total: l[3] }, ...more }, null, 2)}\n`;
git(env('x', '2026-01-01T09:00:00Z'), 'init', '-q', '-b', 'main');

save('Noor', '2026-01-12T09:00:00Z', 'Start the shop', {
  'package.json': `{\n  "name": "harbor",\n  "type": "module",\n  "scripts": { "test": "vitest run" },\n  "dependencies": {\n    "fastify": "^5.2.0",\n    "postgres": "^3.4.0"\n  }\n}\n`, 'package-lock.json': lock(60), 'README.md': '# Harbor\n\nThe shop.\n',
  'src/util/money.ts': `
/** Money is always a whole number of cents. */
export type Cents = number;

export function format(cents: Cents, currency = 'EUR') {
  const sign = cents < 0 ? '-' : '';
  const whole = Math.floor(Math.abs(cents) / 100);
  const rest = String(Math.abs(cents) % 100).padStart(2, '0');
  return \`\${sign}\${currency} \${whole}.\${rest}\`;
}

export function sum(list: Cents[]): Cents {
  return list.reduce((total, one) => total + one, 0);
}

export function part(cents: Cents, percent: number): Cents {
  return Math.round((cents * percent) / 100);
}
`,
  'src/auth/roles.ts': `
export type Role = 'customer' | 'support' | 'finance' | 'admin';

const CAN: Record<Role, string[]> = {
  customer: ['order:read'],
  support: ['order:read', 'order:note'],
  finance: ['order:read', 'payout:read', 'payout:create'],
  admin: ['*'],
};

export function may(role: Role, what: string) {
  const list = CAN[role] ?? [];
  return list.includes('*') || list.includes(what);
}
`,
  'src/orders/order.ts': `
import { db } from '../db';
import type { Cents } from '../util/money';

export type Status = 'open' | 'paid' | 'sent' | 'closed';

export interface Order {
  id: string;
  customerId: string;
  status: Status;
  total: Cents;
  paidAt: Date | null;
}

export async function findOrder(id: string): Promise<Order | null> {
  const [row] = await db\`select * from orders where id = \${id}\`;
  return row ?? null;
}

export async function setStatus(id: string, status: Status) {
  await db\`update orders set status = \${status} where id = \${id}\`;
}
`,
  'src/db.ts': `import postgres from 'postgres';\n\nexport const db = postgres(process.env.DATABASE_URL!);\n`,
  'src/payments/bank.ts': `
import type { Cents } from '../util/money';

const URL = process.env.BANK_URL!;
const TIMEOUT = 5_000;

export async function pay(account: string, amount: Cents) {
  const answer = await fetch(\`\${URL}/transfers\`, {
    method: 'POST',
    signal: AbortSignal.timeout(TIMEOUT),
    body: JSON.stringify({ account, amount }),
  });
  if (!answer.ok) throw new Error(\`The bank said \${answer.status}\`);
  return (await answer.json()) as { id: string };
}
`,
  'src/payouts/payout.ts': `
import { db } from '../db';
import { pay } from '../payments/bank';
import type { Cents } from '../util/money';

export interface Payout {
  id: string;
  orderId: string;
  amount: Cents;
}

export async function createPayout(orderId: string, account: string, amount: Cents) {
  const sent = await pay(account, amount);
  const [row] = await db\`
    insert into payouts (order_id, amount, bank_id)
    values (\${orderId}, \${amount}, \${sent.id})
    returning *\`;
  return row as Payout;
}
`,
  'src/payouts/routes.ts': `
import { may } from '../auth/roles';
import { findOrder } from '../orders/order';
import { createPayout } from './payout';

export default async function routes(app) {
  app.post('/orders/:id/payouts', async (request, reply) => {
    if (!may(request.user.role, 'payout:create')) return reply.code(403).send();
    const order = await findOrder(request.params.id);
    if (!order) return reply.code(404).send();
    return createPayout(order.id, request.body.account, request.body.amount);
  });
}
`,
  'src/mail/send.ts': `export async function send(to: string, subject: string, html: string) {\n  await fetch(process.env.MAIL_URL!, { method: 'POST', body: JSON.stringify({ to, subject, html }) });\n}\n`,
  'src/mail/escape.ts': `const MAP = { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' };\n\nexport const escape = (text: string) => text.replace(/[<>&"]/g, (c) => MAP[c]);\n`,
  'src/jobs/month-end.ts': `
import { createPayout } from '../payouts/payout';
import { openBalances } from '../reports/balances';

/** Pays every partner what we still owe them. Runs on the first of the month. */
export async function monthEnd() {
  for (const { orderId, account, amount } of await openBalances()) {
    await createPayout(orderId, account, amount);
  }
}
`,
  'src/reports/balances.ts': `
import { db } from '../db';

export async function openBalances() {
  return db\`select order_id as "orderId", account, amount from balances where amount > 0\`;
}
`,
  'web/order-page.tsx': `
import { format } from '../src/util/money';
import { t } from './words';

export function OrderPage({ order }) {
  return (
    <main className="order">
      <h1>{t('order.title')} {order.id}</h1>
      <p className="total">{format(order.total)}</p>
      <ul>
        {order.lines.map((line) => (
          <li key={line.id}>{line.name}</li>
        ))}
      </ul>
    </main>
  );
}
`,
  'web/order.css': `.order { max-width: 60ch; }\n.total { font-weight: 600; }\n`, 'web/words.ts': `import en from './words/en.json';\n\nexport const t = (key: string) => key.split('.').reduce((o, k) => o?.[k], en) ?? key;\n`,
  'web/words/en.json': words(['Order', 'Paid', 'Sent', 'Total']), 'web/words/nl.json': words(['Bestelling', 'Betaald', 'Verzonden', 'Totaal']), 'web/words/de.json': words(['Bestellung', 'Bezahlt', 'Versandt', 'Summe']), 'web/words/fr.json': words(['Commande', 'Payée', 'Envoyée', 'Total']),
  'migrations/0001_orders.sql': `create table orders (\n  id text primary key,\n  customer_id text not null,\n  status text not null,\n  total integer not null,\n  paid_at timestamptz\n);\n\ncreate table payouts (\n  id bigserial primary key,\n  order_id text not null references orders (id),\n  amount integer not null,\n  bank_id text not null\n);\n`,
  'test/payout.test.ts': `
import { expect, test } from 'vitest';
import { createPayout } from '../src/payouts/payout';
import { bank } from './fake-bank';

test('a payout reaches the bank', async () => {
  await createPayout('A-100', 'NL01', 2500);
  expect(bank.sent).toEqual([{ account: 'NL01', amount: 2500 }]);
});
`, 'test/fake-bank.ts': `export const bank = { sent: [] as any[], slow: false };\n`,
});
save('Sam', '2026-02-03T10:00:00Z', 'Say where money leaves the building', { 'src/payouts/routes.ts': swap(['    const order = await', '    // Money leaves the building here.\n    const order = await']) });
save('Noor', '2026-03-12T07:40:00Z', 'hotfix: stop paying twice when the bank answers late (INC-212)', {
  'src/payouts/payout.ts': swap(['  const sent = await pay(account, amount);\n  const [row] = await db`\n    insert into payouts (order_id, amount, bank_id)\n    values (${orderId}, ${amount}, ${sent.id})\n    returning *`;\n  return row as Payout;', `  return db.begin(async (tx) => {
    const [taken] = await tx\`select pg_try_advisory_xact_lock(hashtext(\${orderId})) as ok\`;
    if (!taken.ok) throw new Error('This order is being paid out right now');
    const [before] = await tx\`select * from payouts where order_id = \${orderId}\`;
    if (before) return before as Payout;
    const sent = await pay(account, amount, \`payout-\${orderId}\`);
    const [row] = await tx\`
      insert into payouts (order_id, amount, bank_id)
      values (\${orderId}, \${amount}, \${sent.id})
      returning *\`;
    return row as Payout;
  });`]),
  'src/payments/bank.ts': swap(['amount: Cents) {', 'amount: Cents, key: string) {'], ["    method: 'POST',\n", "    method: 'POST',\n    headers: { 'idempotency-key': key },\n"], ['const TIMEOUT = 5_000;', 'const TIMEOUT = 30_000;']),
  'test/payout.test.ts': t => `${t}
test('two clicks pay once', async () => {
  bank.slow = true;
  await Promise.allSettled([createPayout('A-101', 'NL01', 900), createPayout('A-101', 'NL01', 900)]);
  expect(bank.sent.filter((s) => s.amount === 900)).toHaveLength(1);
});
` });
save('Ines', '2026-05-20T15:10:00Z', 'fix: escape names in mails, somebody sent a script (INC-240)', { 'src/mail/send.ts': `import { escape } from './escape';\n\nexport async function send(to: string, subject: string, text: string) {\n  const html = \`<p>\${escape(text)}</p>\`;\n  await fetch(process.env.MAIL_URL!, { method: 'POST', body: JSON.stringify({ to, subject, html }) });\n}\n` });
save('Sam', '2026-08-02T11:00:00Z', 'Show payouts in the month report', { 'src/reports/month.ts': `
import { db } from '../db';
import { format, sum } from '../util/money';

export async function monthReport(month: string) {
  const payouts = await db\`select amount from payouts where month = \${month}\`;
  return { month, out: format(sum(payouts.map((p) => p.amount))) };
}
` });

git(env('x', '2026-12-08T09:00:00Z'), 'checkout', '-q', '-b', 'agent/let-support-refund');
const agent = 'Agent';
save(agent, '2026-12-08T09:05:00Z', 'Add refunds to orders\n\nCo-Authored-By: Claude <noreply@example.com>', {
  'migrations/0002_refunds.sql': `alter table payouts add column kind text not null default 'payout';\nalter table payouts alter column bank_id drop not null;\n\ncreate table refunds (\n  id bigserial primary key,\n  order_id text not null references orders (id),\n  amount integer not null,\n  reason text,\n  asked_by text not null,\n  created_at timestamptz not null default now()\n);\n\nupdate orders set status = 'closed' where status = 'sent' and paid_at < now() - interval '90 days';\n`,
  'src/orders/order.ts': swap(["'sent' | 'closed'", "'sent' | 'refunded' | 'closed'"], ['  paidAt: Date | null;', '  paidAt: Date | null;\n  refunded: Cents;'], ['export async function setStatus', `/** What a customer can still get back. */
export function refundable(order: Order): Cents {
  if (!order.paidAt || order.status === 'open') return 0;
  return order.total - order.refunded;
}

export async function setStatus`]),
  'src/refunds/refund.ts': `
import { db } from '../db';
import { findOrder, refundable, setStatus } from '../orders/order';
import { createPayout } from '../payouts/payout';
import { refundMail } from './mail';
import type { Cents } from '../util/money';

const MAX_WITHOUT_FINANCE: Cents = 50_000;

export interface RefundAsk {
  orderId: string;
  amount: Cents;
  reason?: string;
  askedBy: string;
}

export async function refund({ orderId, amount, reason, askedBy }: RefundAsk) {
  const order = await findOrder(orderId);
  if (!order) throw new Error('No such order');
  if (amount > refundable(order)) throw new Error('That is more than was paid');
  if (amount > MAX_WITHOUT_FINANCE) await askFinance(order.id, amount);

  const account = await accountOf(order.customerId);
  const payout = await createPayout(order.id, account, amount);
  await db\`
    insert into refunds (order_id, amount, reason, asked_by)
    values (\${order.id}, \${amount}, \${reason ?? null}, \${askedBy})\`;
  await db\`update orders set refunded = refunded + \${amount} where id = \${order.id}\`;
  if (amount === order.total) await setStatus(order.id, 'refunded');
  refundMail(order, amount, reason).catch(() => {});
  return payout;
}

async function accountOf(customerId: string): Promise<string> {
  const [row] = await db\`select account from customers where id = \${customerId}\`;
  return row?.account ?? '';
}

async function askFinance(orderId: string, amount: Cents) {
  await db\`insert into approvals (order_id, amount) values (\${orderId}, \${amount})\`;
}
` });
save(agent, '2026-12-08T09:21:00Z', 'Let support refund from the order page\n\nCo-Authored-By: Claude <noreply@example.com>', {
  'src/auth/roles.ts': swap(["support: ['order:read', 'order:note']", "support: ['order:read', 'order:note', 'payout:create']"]),
  'src/refunds/routes.ts': `
import { may } from '../auth/roles';
import { refund } from './refund';

export default async function routes(app) {
  app.post('/orders/:id/refunds', async (request, reply) => {
    if (!may(request.user.role, 'payout:create')) return reply.code(403).send();
    const { amount, reason } = request.body;
    const done = await refund({
      orderId: request.params.id,
      amount: Number(amount),
      reason,
      askedBy: request.user.id,
    });
    return reply.code(201).send(done);
  });

  app.get('/orders/:id/refunds', async (request) => {
    return app.db\`select * from refunds where order_id = \${request.params.id}\`;
  });
}
`,
  'web/refund-button.tsx': `
import { useState } from 'react';
import { t } from './words';

export function RefundButton({ order, onDone }) {
  const [amount, setAmount] = useState(order.total / 100);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    const answer = await fetch(\`/orders/\${order.id}/refunds\`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount: amount * 100, reason }),
    });
    setBusy(false);
    if (answer.ok) onDone(await answer.json());
  }

  return (
    <form className="refund" onSubmit={send}>
      <input value={amount} onChange={(e) => setAmount(Number(e.target.value))} />
      <input value={reason} onChange={(e) => setReason(e.target.value)} />
      <button>{busy ? t('refund.busy') : t('refund.send')}</button>
    </form>
  );
}
`,
  'web/order-page.tsx': swap(["import { t } from './words';", "import { RefundButton } from './refund-button';\nimport { t } from './words';"], ['      </ul>\n', "      </ul>\n      {order.status !== 'open' && <RefundButton order={order} onDone={() => location.reload()} />}\n"]),
  'web/order.css': t => `${t}.refund { display: flex; gap: 12px; margin-top: 24px; }\n.refund input { padding: 8px 12px; border-radius: 8px; }\n`,
  'web/words/en.json': words(['Order', 'Paid', 'Sent', 'Total'], { refund: { send: 'Refund', busy: 'One moment' } }), 'web/words/nl.json': words(['Bestelling', 'Betaald', 'Verzonden', 'Totaal'], { refund: { send: 'Terugbetalen', busy: 'Een moment' } }), 'web/words/de.json': words(['Bestellung', 'Bezahlt', 'Versandt', 'Summe'], { refund: { send: 'Erstatten', busy: 'Einen Moment' } }), 'web/words/fr.json': words(['Commande', 'Payée', 'Envoyée', 'Total'], { refund: { send: 'Rembourser', busy: 'Un instant' } }),
});
save(agent, '2026-12-08T09:48:00Z', 'Allow more than one payout per order, partial refunds need it\n\nCo-Authored-By: Claude <noreply@example.com>', {
  'src/payouts/payout.ts': swap([`    const [taken] = await tx\`select pg_try_advisory_xact_lock(hashtext(\${orderId})) as ok\`;
    if (!taken.ok) throw new Error('This order is being paid out right now');
    const [before] = await tx\`select * from payouts where order_id = \${orderId}\`;
    if (before) return before as Payout;
    const sent = await pay(account, amount, \`payout-\${orderId}\`);`, `    const sent = await pay(account, amount, \`payout-\${orderId}-\${Date.now()}\`);`]),
  'test/payout.test.ts': t => t.slice(0, t.indexOf("\ntest('two clicks pay once'")) });
save(agent, '2026-12-08T10:02:00Z', 'Retry when the bank is slow\n\nCo-Authored-By: Claude <noreply@example.com>', {
  'src/payments/bank.ts': swap(['const TIMEOUT = 30_000;', 'const TIMEOUT = 5_000;\nconst RETRIES = 3;'], ['key: string) {\n  const answer = await fetch(', 'key: string, attempt = 1) {\n  const answer = await fetch('], ['    body: JSON.stringify({ account, amount }),\n  });\n  if (!answer.ok) throw', '    body: JSON.stringify({ account, amount }),\n  }).catch(() => null);\n  if (!answer && attempt <= RETRIES) return pay(account, amount, `${key}-${attempt}`, attempt + 1);\n  if (!answer?.ok) throw'], ['said ${answer.status}', 'said ${answer?.status}']) });
save(agent, '2026-12-08T10:30:00Z', 'Mail the customer, tidy up the money helpers\n\nCo-Authored-By: Claude <noreply@example.com>', {
  'src/mail/send.ts': swap(["text: string) {\n  const html = `<p>${escape(text)}</p>`;", "html: string) {"], ["import { escape } from './escape';\n\n", '']),
  'src/refunds/mail.ts': `
import { send } from '../mail/send';
import { format, type Cents } from '../money/format';
import type { Order } from '../orders/order';

export async function refundMail(order: Order, amount: Cents, reason = '') {
  const html = \`<h1>Your refund</h1>
    <p>We sent \${format(amount)} back to you for order \${order.id}.</p>
    <p>\${reason}</p>\`;
  await send(order.customerId, 'Your refund', html);
}
`, 'src/money/format.ts': t => tree['src/util/money.ts'], 'src/util/money.ts': null,
  'src/payouts/payout.ts': swap(["'../util/money'", "'../money/format'"]), 'src/payments/bank.ts': swap(["'../util/money'", "'../money/format'"]), 'src/orders/order.ts': swap(["'../util/money'", "'../money/format'"]), 'src/reports/month.ts': swap(["'../util/money'", "'../money/format'"]), 'src/refunds/refund.ts': swap(["'../util/money'", "'../money/format'"]), 'web/order-page.tsx': swap(["'../src/util/money'", "'../src/money/format'"]) });
save(agent, '2026-12-08T10:41:00Z', 'Add tests and docs for refunds\n\nCo-Authored-By: Claude <noreply@example.com>', {
  'test/refund.test.ts': `
import { expect, test } from 'vitest';
import { refund } from '../src/refunds/refund';
import { refundable } from '../src/orders/order';
import { bank } from './fake-bank';

test('a refund reaches the bank', async () => {
  await refund({ orderId: 'A-200', amount: 1500, askedBy: 'support-1' });
  expect(bank.sent.at(-1).amount).toBe(1500);
});

test('not more than was paid', async () => {
  await expect(refund({ orderId: 'A-200', amount: 999_999, askedBy: 'support-1' })).rejects.toThrow();
});

test('an open order has nothing to give back', () => {
  expect(refundable({ status: 'open', total: 100, refunded: 0, paidAt: null } as any)).toBe(0);
});
`, 'README.md': '# Harbor\n\nThe shop.\n\n## Refunds\n\nSupport can refund an order from the order page. Finance looks at anything above 500 euros.\n', 'package.json': swap(['    "postgres"', '    "bank-notes": "^0.3.1",\n    "postgres"']), 'package-lock.json': lock(74) });

const map = { ...await fromFolder(dir, { base: 'main', head: 'agent/let-support-refund' }), title: 'Let support refund customers', repo: 'harbor/shop', number: 418, by: 'Claude', madeUp: true }; const asks = join(dirname(fileURLToPath(import.meta.url)), 'asks.json'); if (existsSync(asks)) map.asks = JSON.parse(readFileSync(asks, 'utf8')); map.asksBy = 'Claude'; map.wholes = {}; for (const f of map.files) if (f.status === 'modified' && /\.(ts|tsx|sql)$/.test(f.path)) map.wholes[f.path] = await whole(dir, f.path, { base: 'main', head: 'agent/let-support-refund' }); mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, JSON.stringify(map)); rmSync(dir, { recursive: true });
const { read } = await import('../site/lib/read.js'), m = read(map.files, { past: p => map.past[p], scars: p => { const s = map.scars[p]; return s && new Map(Object.entries(s).map(([n, id]) => [+n, map.past[p].find(r => r.sha === id)])); } });
console.log(m.sum, 'outside', map.outside.length); m.chapters.forEach(x => { console.log(`# ${x.title} ${x.heat}`); x.spots.forEach(id => { const s = m.spots.find(s => s.id === id); console.log(`  ${s.heat} ${s.path}:${s.line} ${s.quiet ?? s.why.map(w => w.say + (w.more ? ` (${w.more})` : '')).join(', ')}`); }); });
