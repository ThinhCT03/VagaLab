import { describe, expect, it } from "vitest";
import { readRuntimeConfig } from "../../worker/config";

// Synthetic, test-only values.
const PEPPER = "11".repeat(32);
const RATE_KEY = "22".repeat(32);
const fakeDb = { prepare: () => undefined } as unknown as D1Database;

const valid = { DB: fakeDb, APP_ORIGIN: "http://localhost:8787", PIN_PEPPER_V1: PEPPER, RATE_LIMIT_KEY: RATE_KEY };

describe("readRuntimeConfig", () => {
  it("accepts complete local configuration", () => {
    const config = readRuntimeConfig(valid);
    expect(config?.appOrigin).toBe("http://localhost:8787");
    expect(config?.pinPepperV1.byteLength).toBe(32);
  });

  it("accepts an exact HTTPS origin", () => {
    expect(readRuntimeConfig({ ...valid, APP_ORIGIN: "https://staging.example.test" })).not.toBeNull();
  });

  it.each([
    ["missing DB", { DB: undefined }],
    ["missing origin", { APP_ORIGIN: undefined }],
    ["origin with path", { APP_ORIGIN: "https://example.test/app" }],
    ["origin with trailing slash", { APP_ORIGIN: "https://example.test/" }],
    ["plain http on a public host", { APP_ORIGIN: "http://example.test" }],
    ["missing pepper", { PIN_PEPPER_V1: undefined }],
    ["short pepper", { PIN_PEPPER_V1: "ab".repeat(16) }],
    ["non-hex pepper", { PIN_PEPPER_V1: "zz".repeat(32) }],
    ["missing rate-limit key", { RATE_LIMIT_KEY: "" }],
    ["identical secrets", { RATE_LIMIT_KEY: PEPPER }],
  ])("fails closed with %s", (_label, override) => {
    expect(readRuntimeConfig({ ...valid, ...override })).toBeNull();
  });
});
