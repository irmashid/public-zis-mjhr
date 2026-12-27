import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

const DRIZZLE_DIR = path.resolve(process.cwd(), 'drizzle');

export function listMigrationFiles(): string[] {
  return fs
    .readdirSync(DRIZZLE_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b));
}

export function applyAllMigrations(sqlite: DatabaseSync): string[] {
  sqlite.exec('PRAGMA foreign_keys = ON;');
  const files = listMigrationFiles();
  for (const file of files) {
    const sqlText = fs.readFileSync(path.join(DRIZZLE_DIR, file), 'utf8');
    sqlite.exec(sqlText);
  }
  return files;
}

/**
 * Wrapper D1Database berbasis node:sqlite (DatabaseSync) untuk pengujian integrasi
 * yang memerlukan transaksi atomik db.batch, changes(), CHECK constraint, FK, dan trigger nyata.
 */
export function createSqliteTestD1() {
  const sqlite = new DatabaseSync(':memory:');
  applyAllMigrations(sqlite);

  const normalizeValues = (values: unknown[]): SQLInputValue[] =>
    values.map((v) => {
      if (v === undefined) return null;
      if (typeof v === 'boolean') return v ? 1 : 0;
      return v as SQLInputValue;
    });

  const executeOne = (query: string, boundValues: unknown[]) => {
    const stmt = sqlite.prepare(query);
    const params = normalizeValues(boundValues);
    const lower = query.trim().toLowerCase();
    const returnsRows =
      lower.startsWith('select') ||
      lower.startsWith('pragma') ||
      lower.includes(' returning ');

    if (returnsRows) {
      const objRows = stmt.all(...params) as Array<Record<string, unknown>>;
      const rawRows = objRows.map((r) => Object.values(r));
      return { objRows, rawRows, changes: 0 };
    }

    const info = stmt.run(...params);
    return { objRows: [], rawRows: [], changes: Number(info.changes ?? 0) };
  };

  const makePrepared = (query: string) => {
    let boundValues: unknown[] = [];
    const prepared = {
      query,
      getBound: () => boundValues,
      bind: (...values: unknown[]) => {
        boundValues = values;
        return prepared;
      },
      raw: async () => executeOne(query, boundValues).rawRows,
      all: async () => {
        const res = executeOne(query, boundValues);
        return { results: res.objRows, success: true, meta: { changes: res.changes } };
      },
      first: async () => {
        const res = executeOne(query, boundValues);
        return res.objRows[0] ?? null;
      },
      run: async () => {
        const res = executeOne(query, boundValues);
        return { results: [], success: true, meta: { changes: res.changes } };
      },
    };
    return prepared;
  };

  const db = {
    prepare: (query: string) => makePrepared(query),
    batch: async (stmts: Array<ReturnType<typeof makePrepared>>) => {
      sqlite.exec('BEGIN IMMEDIATE;');
      try {
        const out = stmts.map((s) => {
          const res = executeOne(s.query, s.getBound());
          return { results: res.objRows, success: true, meta: { changes: res.changes } };
        });
        sqlite.exec('COMMIT;');
        return out;
      } catch (err) {
        sqlite.exec('ROLLBACK;');
        throw err;
      }
    },
    exec: async (query: string) => {
      sqlite.exec(query);
      return { count: 0, duration: 0 };
    },
    dump: async () => new ArrayBuffer(0),
    withSession: () => {
      throw new Error('not implemented');
    },
  } as unknown as D1Database;

  return { sqlite, db };
}
