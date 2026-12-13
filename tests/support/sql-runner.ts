/**
 * One small async interface over the two SQLite engines the tests use, so the same schema cases
 * and fixtures run on in-memory Node SQLite and on local D1 (Miniflare). Test-only.
 */
export type SqlValue = string | number | null | Uint8Array;
export type SqlRow = Record<string, unknown>;

export type SqlRunner = {
  readonly engine: "node-sqlite" | "d1";
  run(sql: string, ...params: SqlValue[]): Promise<void>;
  get(sql: string, ...params: SqlValue[]): Promise<SqlRow | null>;
  all(sql: string, ...params: SqlValue[]): Promise<SqlRow[]>;
};

function d1Value(value: SqlValue): string | number | null | ArrayBuffer {
  return value instanceof Uint8Array ? value.slice().buffer : value;
}

export function d1Runner(db: D1Database): SqlRunner {
  const bind = (sql: string, params: SqlValue[]) => db.prepare(sql).bind(...params.map(d1Value));
  return {
    engine: "d1",
    async run(sql, ...params) {
      await bind(sql, params).run();
    },
    async get(sql, ...params) {
      return bind(sql, params).first<SqlRow>();
    },
    async all(sql, ...params) {
      return (await bind(sql, params).all<SqlRow>()).results;
    },
  };
}

/** Normalizes a BLOB column from either engine (Uint8Array, ArrayBuffer or number[]) to hex. */
export function blobHex(value: unknown): string {
  const bytes =
    value instanceof Uint8Array
      ? value
      : value instanceof ArrayBuffer
        ? new Uint8Array(value)
        : Array.isArray(value)
          ? Uint8Array.from(value as number[])
          : null;
  if (bytes === null) throw new TypeError("not a blob");
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
