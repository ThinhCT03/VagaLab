import { EXIT, OperatorError } from "../errors.ts";
import type { OperatorDb, Row, SqlParam, Statement } from "./port.ts";
import { persistPath, requireState, stateConfigPath } from "./state.ts";

/**
 * Opens the isolated local D1 through Wrangler's local platform proxy (Miniflare). Remote bindings
 * are disabled, the config is the generated local-only one inside the state directory, and the
 * persistence path is the state's own v3 directory, so this can only ever reach that file.
 */
type D1Result = { results?: Row[] };
type D1PreparedLike = {
  bind(...values: unknown[]): D1PreparedLike;
  first(): Promise<Row | null>;
  all(): Promise<D1Result>;
  run(): Promise<unknown>;
};
type D1Like = {
  prepare(sql: string): D1PreparedLike;
  batch(statements: D1PreparedLike[]): Promise<unknown>;
};

function d1Value(value: SqlParam): string | number | null | ArrayBuffer {
  return value instanceof Uint8Array ? value.slice().buffer : value;
}

export async function openLocalD1(stateDir: string): Promise<OperatorDb> {
  requireState(stateDir);
  // Loaded on demand: Wrangler is large, and commands that never open the database stay fast.
  const { getPlatformProxy } = await import("wrangler");
  let proxy: Awaited<ReturnType<typeof getPlatformProxy>>;
  try {
    proxy = await getPlatformProxy({
      configPath: stateConfigPath(stateDir),
      persist: { path: persistPath(stateDir) },
      remoteBindings: false,
    });
  } catch {
    throw new OperatorError(EXIT.NOT_READY, `could not open the isolated local database at ${stateDir}`);
  }
  const db = (proxy.env as Record<string, unknown>).DB as D1Like | undefined;
  if (db === undefined) {
    await proxy.dispose();
    throw new OperatorError(EXIT.NOT_READY, "the isolated database config has no DB binding");
  }
  const prepare = (sql: string, params: readonly SqlParam[]) => db.prepare(sql).bind(...params.map(d1Value));
  return {
    label: `local D1 ${stateDir}`,
    first: (sql, ...params) => prepare(sql, params).first(),
    all: async (sql, ...params) => (await prepare(sql, params).all()).results ?? [],
    batch: async (statements: readonly Statement[]) => {
      await db.batch(statements.map((s) => prepare(s.sql, s.params)));
    },
    close: () => proxy.dispose(),
  };
}
