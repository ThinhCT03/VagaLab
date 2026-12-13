import { randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    projects: [
      {
        // Shared modules, crypto and the reference schema in plain Node.
        test: {
          name: "node",
          include: ["tests/unit/**/*.test.ts"],
          environment: "node",
        },
      },
      {
        // Worker code inside workerd with an isolated, in-memory local D1 per test file.
        plugins: [
          cloudflareTest(async () => ({
            wrangler: { configPath: "./wrangler.jsonc" },
            miniflare: {
              bindings: {
                TEST_MIGRATIONS: await readD1Migrations(path.join(root, "migrations")),
                // Fresh synthetic secrets per run. Never real values.
                PIN_PEPPER_V1: randomBytes(32).toString("hex"),
                RATE_LIMIT_KEY: randomBytes(32).toString("hex"),
              },
              // A second, empty database the migration precondition tests migrate step by step.
              // DB from wrangler.jsonc is listed again because this option replaces that list.
              d1Databases: { DB: "00000000-0000-4000-8000-000000000000", MIGRATION_DB: "migration-check" },
            },
          })),
        ],
        test: {
          name: "worker",
          include: ["tests/worker/**/*.test.ts"],
          setupFiles: ["./tests/worker/apply-migrations.ts"],
        },
      },
    ],
  },
});
