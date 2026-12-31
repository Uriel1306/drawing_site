// The small slice of Node the tests use, declared here so no Node types leak into Worker code.
declare module '*.sql?raw' {
  const sql: string;
  export default sql;
}

interface NodeSqliteStatement {
  all(...params: unknown[]): unknown[];
  run(...params: unknown[]): { changes: number | bigint };
}

interface NodeSqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): NodeSqliteStatement;
}

declare const process: {
  getBuiltinModule(id: 'node:sqlite'): {
    DatabaseSync: new (path: string) => NodeSqliteDatabase;
  };
};
