/**
 * Small helpers at the D1 boundary: bind blobs, read typed columns and fail loudly on a row of the
 * wrong shape. No query building, no generic repository. Each module in worker/db owns its SQL.
 */

/** A stored value did not have the shape the schema guarantees: treat as an outage, never guess. */
export class DbShapeError extends Error {
  constructor(column: string) {
    super(`unexpected value in column ${column}`);
    this.name = "DbShapeError";
  }
}

export type RawRow = Record<string, unknown>;

/** D1 binds ArrayBuffer as BLOB. Copy so a caller's buffer is never shared with the driver. */
export function blob(bytes: Uint8Array): ArrayBuffer {
  return bytes.slice().buffer;
}

export function readText(row: RawRow, column: string): string {
  const value = row[column];
  if (typeof value !== "string") throw new DbShapeError(column);
  return value;
}

export function readNullableText(row: RawRow, column: string): string | null {
  const value = row[column];
  if (value === null) return null;
  if (typeof value !== "string") throw new DbShapeError(column);
  return value;
}

export function readInt(row: RawRow, column: string): number {
  const value = row[column];
  if (typeof value !== "number" || !Number.isSafeInteger(value)) throw new DbShapeError(column);
  return value;
}

export function readNullableInt(row: RawRow, column: string): number | null {
  return row[column] === null ? null : readInt(row, column);
}

export function readFlag(row: RawRow, column: string): boolean {
  const value = readInt(row, column);
  if (value !== 0 && value !== 1) throw new DbShapeError(column);
  return value === 1;
}

export function readEnum<const T extends string>(row: RawRow, column: string, allowed: readonly T[]): T {
  const value = readText(row, column);
  const match = allowed.find((option) => option === value);
  if (match === undefined) throw new DbShapeError(column);
  return match;
}

export function readNullableEnum<const T extends string>(row: RawRow, column: string, allowed: readonly T[]): T | null {
  return row[column] === null ? null : readEnum(row, column, allowed);
}

/** D1 returns BLOB columns as number arrays; other drivers use ArrayBuffer or Uint8Array. */
export function readBytes(row: RawRow, column: string, length: number): Uint8Array {
  const value = row[column];
  let bytes: Uint8Array;
  if (value instanceof Uint8Array) bytes = new Uint8Array(value);
  else if (value instanceof ArrayBuffer) bytes = new Uint8Array(value.slice(0));
  else if (Array.isArray(value) && value.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) {
    bytes = Uint8Array.from(value as number[]);
  } else throw new DbShapeError(column);
  if (bytes.byteLength !== length) throw new DbShapeError(column);
  return bytes;
}
