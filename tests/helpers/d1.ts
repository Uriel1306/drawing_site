import init from '../../migrations/0001_init.sql?raw';
import seed from '../../migrations/0002_seed.sql?raw';
import ordersPayments from '../../migrations/0003_orders_payments.sql?raw';
import admin from '../../migrations/0004_admin.sql?raw';

interface Result {
  results: Record<string, unknown>[];
  meta: { changes: number };
}

/**
 * The subset of D1 the Worker uses, over an in-memory SQLite loaded with the real migrations.
 * `queries` records the SQL of every executed statement.
 */
export function createTestDb() {
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
  const sqlite = new DatabaseSync(':memory:');
  const queries: string[] = [];
  sqlite.exec('PRAGMA foreign_keys = ON');
  for (const migration of [init, seed, ordersPayments, admin]) sqlite.exec(migration);

  const statement = (sql: string, params: unknown[]) => {
    const execute = (): Result => {
      queries.push(sql);
      const prepared = sqlite.prepare(sql);
      if (/^\s*select/i.test(sql) || /\breturning\b/i.test(sql)) {
        return { results: prepared.all(...params) as Record<string, unknown>[], meta: { changes: 0 } };
      }
      return { results: [], meta: { changes: Number(prepared.run(...params).changes) } };
    };
    return {
      execute,
      bind: (...values: unknown[]) => statement(sql, values),
      first: async () => execute().results[0] ?? null,
      all: async () => execute(),
      run: async () => execute(),
    };
  };

  /** One transaction, like D1: the first error rolls everything back. */
  const batch = async (statements: { execute: () => Result }[]) => {
    sqlite.exec('BEGIN');
    try {
      const results = statements.map((item) => item.execute());
      sqlite.exec('COMMIT');
      return results;
    } catch (error) {
      sqlite.exec('ROLLBACK');
      throw error;
    }
  };

  const db = { prepare: (sql: string) => statement(sql, []), batch };
  return Object.assign(db as unknown as D1Database, { queries });
}
