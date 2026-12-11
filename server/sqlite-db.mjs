import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = fileURLToPath(new URL('../', import.meta.url));

class SqlitePreparedStatement {
  constructor(owner, sql, values = []) {
    this.owner = owner;
    this.sql = sql;
    this.values = values;
  }

  bind(...values) {
    return new SqlitePreparedStatement(this.owner, this.sql, values);
  }

  _stmt() {
    return this.owner.sqlite.prepare(this.sql);
  }

  async first(column) {
    const row = this._stmt().get(...this.values);
    if (!row) return null;
    return column ? row[column] : { ...row };
  }

  async all() {
    const rows = this._stmt().all(...this.values);
    return { success: true, results: rows.map(row => ({ ...row })) };
  }

  runSync() {
    const result = this._stmt().run(...this.values);
    return {
      success: true,
      meta: {
        changes: Number(result.changes),
        last_row_id: Number(result.lastInsertRowid),
      },
    };
  }

  async run() {
    return this.runSync();
  }
}

export class DurableSqliteDB {
  constructor(filename) {
    this.filename = filename;
    if (filename !== ':memory:') {
      mkdirSync(path.dirname(filename), { recursive: true });
    }
    this.sqlite = new DatabaseSync(filename);
    if (filename !== ':memory:') {
      this.sqlite.exec('PRAGMA journal_mode = WAL;');
      this.sqlite.exec('PRAGMA synchronous = NORMAL;');
      this.sqlite.exec('PRAGMA busy_timeout = 5000;');
    }
  }

  prepare(sql) {
    return new SqlitePreparedStatement(this, sql);
  }

  async exec(sql) {
    this.sqlite.exec(sql);
    return { count: 0, duration: 0 };
  }

  migrateAll(drizzleDir = path.join(ROOT_DIR, 'drizzle')) {
    const files = readdirSync(drizzleDir)
      .filter(f => f.endsWith('.sql'))
      .sort();
    for (const file of files) {
      const raw = readFileSync(path.join(drizzleDir, file), 'utf8');
      const statements = raw
        .split('--> statement-breakpoint')
        .map(chunk => chunk.replace(/CREATE\s+TABLE\s+(?!IF\s+NOT\s+EXISTS)/gi, 'CREATE TABLE IF NOT EXISTS ').trim())
        .filter(Boolean);
      for (const stmt of statements) {
        this.sqlite.exec(stmt);
      }
    }
    return this;
  }

  async batch(statements) {
    this.sqlite.exec('BEGIN');
    try {
      const results = statements.map(stmt => {
        if (stmt.owner !== this) {
          throw new Error('Statement belongs to another database instance.');
        }
        return stmt.runSync();
      });
      this.sqlite.exec('COMMIT');
      return results;
    } catch (error) {
      this.sqlite.exec('ROLLBACK');
      throw error;
    }
  }

  close() {
    this.sqlite.close();
  }
}

export function openDefaultDatabase(customPath) {
  const dbPath = customPath || process.env.ICMF_DB_PATH || path.join(ROOT_DIR, 'data', 'icmf-google.sqlite');
  const db = new DurableSqliteDB(dbPath);
  db.migrateAll();
  return db;
}
