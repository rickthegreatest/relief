/** What must survive a restart: what people looked at and said, and a record of it for whoever has to prove it later. */
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export class Oops extends Error { constructor(status, message) { super(message); this.status = status; } }
export const need = (ok, message, status = 400) => { if (!ok) throw new Oops(status, message); };
export const token = (n = 18) => randomBytes(n).toString('base64url'), hash = s => createHash('sha256').update(String(s)).digest('base64url');
export function createStore(file, { now = Date.now, keepDays = 0 } = {}) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true, mode: 0o700 }); const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS rooms(key TEXT PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS looked(at INTEGER NOT NULL, who TEXT NOT NULL, account TEXT, change TEXT NOT NULL, version TEXT, what TEXT NOT NULL, place TEXT) STRICT;
    CREATE TABLE IF NOT EXISTS cover(key TEXT PRIMARY KEY, head TEXT NOT NULL, data TEXT NOT NULL, at INTEGER NOT NULL) STRICT;
    CREATE INDEX IF NOT EXISTS looked_change ON looked(change, at);`);
  const q = { room: db.prepare('SELECT data FROM rooms WHERE key=?'), put: db.prepare('INSERT INTO rooms VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET data=excluded.data, at=excluded.at'), look: db.prepare('INSERT INTO looked VALUES(?,?,?,?,?,?,?)'), all: db.prepare('SELECT * FROM looked ORDER BY at'), cover: db.prepare('SELECT head, data FROM cover WHERE key=?'), covered: db.prepare('INSERT INTO cover VALUES(?,?,?,?) ON CONFLICT(key) DO UPDATE SET head=excluded.head, data=excluded.data, at=excluded.at') };
  const sweep = () => { if (keepDays) for (const t of ['rooms', 'cover']) db.prepare(`DELETE FROM ${t} WHERE at<?`).run(now() - keepDays * 86_400_000); }; sweep();
  return { room: key => { const r = q.room.get(key); return r ? JSON.parse(r.data) : null; }, keep: (key, data) => q.put.run(key, JSON.stringify(data), now()), record: (who, change, version, what, place = null) => q.look.run(now(), who.name, who.account ?? null, change, version ?? null, what, place), looked: () => q.all.all(), cover: (key, head) => { const r = q.cover.get(key); return r && r.head === head ? JSON.parse(r.data) : null; }, covered: (key, head, data) => q.covered.run(key, head, JSON.stringify(data), now()), sweep, alive: () => !!db.prepare('SELECT 1').get(), close: () => db.close() };
}
