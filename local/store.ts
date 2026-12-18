import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { WORK_PAGE, hasWork, type Journey, type Store } from '../app/journey.js';

export class LocalStore implements Store {
  readonly db: DatabaseSync;
  constructor(file = process.env.FOG_DB ?? '.demo/journeys.sqlite') {
    mkdirSync(dirname(file), {recursive:true, mode:0o700});
    this.db = new DatabaseSync(file);
    this.db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS trips(id TEXT PRIMARY KEY, rev INTEGER, work INTEGER, body TEXT); CREATE TABLE IF NOT EXISTS inbox(publication TEXT PRIMARY KEY, alert TEXT); CREATE TABLE IF NOT EXISTS scheduler(paused INTEGER); CREATE INDEX IF NOT EXISTS trip_work ON trips(work,id); CREATE TABLE IF NOT EXISTS work_cursor(singleton INTEGER PRIMARY KEY,last_id TEXT);');
  }
  async get(id: string): Promise<Journey | undefined> {
    const row = this.db.prepare('SELECT body FROM trips WHERE id=?').get(id);
    return row ? JSON.parse(String(row.body)) : undefined;
  }
  async put(row: Journey, expected: number) {
    const args = [row.rev, Number(hasWork(row)), JSON.stringify(row), row.id];
    const result = expected === 0
      ? this.db.prepare('INSERT OR IGNORE INTO trips(rev,work,body,id) VALUES(?,?,?,?)').run(...args)
      : this.db.prepare('UPDATE trips SET rev=?,work=?,body=? WHERE id=? AND rev=?').run(...args, expected);
    return result.changes === 1;
  }
  async *work() {
    const cursor = this.db.prepare('SELECT last_id FROM work_cursor WHERE singleton=1').get();
    const rows = this.db.prepare('SELECT id FROM trips WHERE work=1 AND id>? ORDER BY id LIMIT ?')
      .all(String(cursor?.last_id ?? ''),WORK_PAGE);
    for (const row of rows) yield String(row.id);
    this.db.prepare('INSERT OR REPLACE INTO work_cursor VALUES(1,?)')
      .run(rows.length === WORK_PAGE ? String(rows.at(-1)!.id) : '');
  }
}
