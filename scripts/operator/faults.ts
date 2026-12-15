import type { OperatorDb } from "./db/port.ts";

/**
 * Deliberate failures for drills (slice 3C) and tests. Wraps a database so that a write commits
 * and then reports an error (a lost acknowledgement), and/or every read after the first write
 * fails (the database became unreachable). The real database underneath is always the isolated
 * local one; nothing here can reach anything else.
 */
export type Faults = {
  /** The write commits, then the call throws. */
  commitThenFail?: boolean;
  /** Every read after the first write throws. */
  failReadsAfterWrite?: boolean;
  /**
   * Only the first n statements of the write are sent (as their own atomic batch), then the call
   * throws: an import interrupted part-way, as a non-atomic or multi-request import would be.
   */
  truncateWriteTo?: number;
};

export class InjectedFault extends Error {
  constructor(what: string) {
    super(`drill: injected ${what}`);
    this.name = "InjectedFault";
  }
}

export function withFaults(db: OperatorDb, faults: Faults): OperatorDb {
  let wrote = false;
  const guardRead = () => {
    if (faults.failReadsAfterWrite && wrote) throw new InjectedFault("read failure");
  };
  return {
    label: `${db.label} (drill: injected faults)`,
    first: async (sql, ...params) => {
      guardRead();
      return db.first(sql, ...params);
    },
    all: async (sql, ...params) => {
      guardRead();
      return db.all(sql, ...params);
    },
    batch: async (statements) => {
      if (faults.truncateWriteTo !== undefined) {
        await db.batch(statements.slice(0, faults.truncateWriteTo));
        wrote = true;
        throw new InjectedFault("interruption");
      }
      await db.batch(statements);
      wrote = true;
      if (faults.commitThenFail) throw new InjectedFault("lost acknowledgement");
    },
    close: () => db.close(),
  };
}
