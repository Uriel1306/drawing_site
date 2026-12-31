import schema from '../../migrations/0001_init.sql?raw';

/** The subset of D1 the Worker uses, over an in-memory SQLite loaded with the real schema. */
export function createTestDb(): D1Database {
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  sqlite.exec(schema);

  const statement = (sql: string, params: unknown[]) => {
    const rows = () => sqlite.prepare(sql).all(...params) as Record<string, unknown>[];
    return {
      bind: (...values: unknown[]) => statement(sql, values),
      first: async () => rows()[0] ?? null,
      all: async () => ({ results: rows() }),
      run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...params).changes) } }),
    };
  };

  return { prepare: (sql: string) => statement(sql, []) } as unknown as D1Database;
}
