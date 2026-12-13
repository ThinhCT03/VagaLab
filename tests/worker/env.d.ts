import type { D1Migration } from "cloudflare:test";

declare global {
  namespace Cloudflare {
    interface Env {
      TEST_MIGRATIONS: D1Migration[];
      /** Empty scratch database for migration precondition tests; never migrated by setup. */
      MIGRATION_DB: D1Database;
    }
  }
}
