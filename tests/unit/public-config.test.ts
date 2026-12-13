import { describe, expect, it } from "vitest";
import { hasAnyContactChannel, parseChannelUrl, publicConfig } from "../../src/lib/public-config";

describe("parseChannelUrl", () => {
  it("accepts HTTPS links on the channel's own host", () => {
    expect(parseChannelUrl("zalo", "https://zalo.me/0900000000")).toBe("https://zalo.me/0900000000");
    expect(parseChannelUrl("messenger", " https://m.me/example.page ")).toBe("https://m.me/example.page");
  });

  it.each([
    ["missing", "zalo", undefined],
    ["empty", "zalo", ""],
    ["plain http", "zalo", "http://zalo.me/0900000000"],
    ["credentials", "zalo", "https://user:pass@zalo.me/0900000000"],
    ["non-standard port", "zalo", "https://zalo.me:8443/0900000000"],
    ["wrong host", "zalo", "https://zalo.me.example.com/0900000000"],
    ["other channel host", "messenger", "https://zalo.me/0900000000"],
    ["javascript URL", "messenger", "javascript:alert(1)"],
    ["not a URL", "messenger", "m.me/example"],
  ] as const)("rejects %s", (_label, channel, raw) => {
    expect(parseChannelUrl(channel, raw)).toBeNull();
  });
});

describe("default public configuration", () => {
  it("keeps sales and LED claims disabled and hides unconfigured channels", () => {
    expect(publicConfig.salesEnabled).toBe(false);
    expect(publicConfig.ledClaimsEnabled).toBe(false);
    expect(hasAnyContactChannel({ ...publicConfig, contact: { zalo: null, messenger: null } })).toBe(false);
  });
});
