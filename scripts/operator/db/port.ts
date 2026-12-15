/**
 * The small database surface operator commands use. Two implementations exist: the isolated local
 * D1 (db/local-d1.ts, through Wrangler's local proxy) and an in-memory Node SQLite adapter used by
 * tests. Reads throw on any failure; only a read that succeeds and returns no row means "absent".
 * batch() must be atomic: every statement commits or none does.
 */
export type SqlParam = string | number | null | Uint8Array;
export type Statement = { sql: string; params: readonly SqlParam[] };
export type Row = Record<string, unknown>;

export interface OperatorDb {
  /** Human-readable target, for status lines (never a secret). */
  readonly label: string;
  first(sql: string, ...params: SqlParam[]): Promise<Row | null>;
  all(sql: string, ...params: SqlParam[]): Promise<Row[]>;
  batch(statements: readonly Statement[]): Promise<void>;
  close(): Promise<void>;
}

export function stmt(sql: string, ...params: SqlParam[]): Statement {
  return { sql, params };
}

/** BLOB columns arrive as Uint8Array (Node SQLite), ArrayBuffer or number[] (D1). */
export function toBytes(value: unknown): Uint8Array | null {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (Array.isArray(value) && value.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) return Uint8Array.from(value as number[]);
  return null;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function hexToBytes(hex: string): Uint8Array {
  if (!/^(?:[0-9a-f]{2})*$/.test(hex)) throw new TypeError("invalid hex");
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  let diff = 0;
  for (let i = 0; i < a.byteLength; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}
