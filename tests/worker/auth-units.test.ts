import { describe, expect, it } from "vitest";
import { readSessionCookie, SESSION_COOKIE } from "../../worker/auth/cookie";
import { bucketDigest, ipv6Prefix64, limiterSource } from "../../worker/auth/rate-limit";
import { hashPresentedToken, newSessionToken } from "../../worker/auth/session-token";
import * as entry from "../../worker/index";
import { hasAllowedOrigin, hasDuplicateKeys, MAX_JSON_BYTES, readJsonObject, requireEmptyBody } from "../../worker/http/request";

/** Pure helpers behind the Slice 4 routes, run in workerd like the routes themselves. */
const json = (body: BodyInit | null, headers: Record<string, string> = { "Content-Type": "application/json" }) =>
  new Request("http://localhost/x", { method: "POST", body, headers });

describe("hasDuplicateKeys", () => {
  it.each([
    ['{"a":1,"b":2}', false],
    ['{"a":1,"a":2}', true],
    ['{"pin":"1","p\\u0069n":"2"}', true],
    ['{"a":{"b":1,"b":2}}', true],
    ['{"a":{"b":1},"c":{"b":2}}', false],
    ['{"a":["a","a"],"b":"a"}', false],
    ['{"a":"\\"a\\":","b":1}', false],
    ['[{"a":1},{"a":1}]', false],
  ])("%s → %s", (text, expected) => {
    expect(hasDuplicateKeys(text)).toBe(expected);
  });
});

describe("readJsonObject", () => {
  const keys = ["cardId", "pin"] as const;
  it("accepts exactly the expected keys", async () => {
    const result = await readJsonObject(json('{"cardId":"X","pin":"012345"}'), keys);
    expect(result).toEqual({ ok: true, value: { cardId: "X", pin: "012345" } });
  });

  it.each([
    ["missing key", '{"cardId":"X"}'],
    ["unknown key", '{"cardId":"X","pin":"1","extra":1}'],
    ["array body", "[]"],
    ["null body", "null"],
    ["malformed JSON", '{"cardId":'],
    ["empty body", ""],
    ["prototype key", '{"cardId":"X","__proto__":"1"}'],
  ])("rejects %s with INVALID_REQUEST", async (_label, body) => {
    expect(await readJsonObject(json(body), keys)).toEqual({ ok: false, code: "INVALID_REQUEST" });
  });

  it("rejects invalid UTF-8", async () => {
    const bytes = new Uint8Array([0x7b, 0x22, 0xff, 0x22, 0x3a, 0x31, 0x7d]);
    expect(await readJsonObject(json(bytes), keys)).toEqual({ ok: false, code: "INVALID_REQUEST" });
  });

  it.each([
    [null],
    ["text/plain"],
    ["application/json; charset=latin1"],
    ["application/jsonx"],
    ["application/x-www-form-urlencoded"],
  ])("rejects Content-Type %s with UNSUPPORTED_MEDIA", async (type) => {
    const headers: Record<string, string> = type === null ? {} : { "Content-Type": type };
    expect(await readJsonObject(json('{"cardId":"X","pin":"1"}', headers), keys)).toEqual({ ok: false, code: "UNSUPPORTED_MEDIA" });
  });

  it("accepts charset=utf-8 in any case", async () => {
    const result = await readJsonObject(json('{"cardId":"X","pin":"1"}', { "Content-Type": "Application/JSON; Charset=UTF-8" }), keys);
    expect(result.ok).toBe(true);
  });

  it("caps the body at 16 KiB whether or not Content-Length is declared", async () => {
    const big = JSON.stringify({ cardId: "X", pin: "x".repeat(MAX_JSON_BYTES) });
    expect(await readJsonObject(json(big), keys)).toEqual({ ok: false, code: "TOO_LARGE" });
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(big));
        controller.close();
      },
    });
    const streamed = new Request("http://localhost/x", { method: "POST", body: stream, headers: { "Content-Type": "application/json" } });
    expect(streamed.headers.get("Content-Length")).toBeNull();
    expect(await readJsonObject(streamed, keys)).toEqual({ ok: false, code: "TOO_LARGE" });
  });
});

describe("requireEmptyBody", () => {
  it("accepts no body and rejects any byte", async () => {
    expect(await requireEmptyBody(new Request("http://localhost/x", { method: "POST" }))).toBeNull();
    expect(await requireEmptyBody(json("{}"))).toEqual({ ok: false, code: "INVALID_REQUEST" });
  });
});

describe("hasAllowedOrigin", () => {
  const app = "https://vagalab.vn";
  it.each([
    [app, true],
    [null, false],
    ["null", false],
    ["https://vagalab.vn.evil.example", false],
    ["https://VAGALAB.vn", false],
    ["https://vagalab.vn/", false],
    ["http://vagalab.vn", false],
  ])("%s → %s", (origin, expected) => {
    const headers: Record<string, string> = origin === null ? {} : { Origin: origin };
    expect(hasAllowedOrigin(new Request("https://vagalab.vn/api", { method: "POST", headers }), app)).toBe(expected);
  });
});

describe("session cookie and token", () => {
  const withCookie = (value: string) => new Request("http://localhost/", { headers: { Cookie: value } });

  it("reads the session cookie among others", () => {
    expect(readSessionCookie(withCookie(`a=1; ${SESSION_COOKIE}=abc; b=2`))).toBe("abc");
    expect(readSessionCookie(withCookie("a=1"))).toBeNull();
    expect(readSessionCookie(new Request("http://localhost/"))).toBeNull();
  });

  it("refuses a duplicated session cookie name", () => {
    expect(readSessionCookie(withCookie(`${SESSION_COOKIE}=a; ${SESSION_COOKIE}=b`))).toBeNull();
  });

  it("ignores a similarly named cookie", () => {
    expect(readSessionCookie(withCookie("vagalab_session=abc; __Host-vagalab_session2=x"))).toBeNull();
  });

  it("hashes only canonical 32-byte base64url tokens", async () => {
    const token = newSessionToken();
    expect(token.value).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hashPresentedToken(token.value)).toEqual(token.hash);
    const expected = new Uint8Array(await crypto.subtle.digest("SHA-256", Uint8Array.from(atob(token.value.replace(/-/g, "+").replace(/_/g, "/") + "="), (c) => c.charCodeAt(0))));
    expect(token.hash).toEqual(expected);
    for (const bad of [null, "", "short", `${token.value}=`, `${token.value.slice(0, 42)}!`, `${token.value}A`]) {
      expect(hashPresentedToken(bad)).toBeNull();
    }
    // Same bytes, stray low bits in the final character: not the canonical encoding.
    const last = token.value.at(-1) as string;
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    const index = alphabet.indexOf(last);
    const sibling = alphabet[(index & ~3) | ((index + 1) & 3)] as string;
    expect(hashPresentedToken(token.value.slice(0, 42) + sibling)).toBeNull();
  });

  it("issues distinct tokens", () => {
    const values = new Set(Array.from({ length: 64 }, () => newSessionToken().value));
    expect(values.size).toBe(64);
  });
});

describe("limiter source", () => {
  const from = (headers: Record<string, string>) => limiterSource(new Request("http://localhost/", { headers }));

  it("uses only CF-Connecting-IP", () => {
    expect(from({ "CF-Connecting-IP": "203.0.113.7" })).toBe("v4:203.0.113.7");
    expect(from({ "X-Forwarded-For": "203.0.113.7", "X-Real-IP": "203.0.113.8", "True-Client-IP": "203.0.113.9" })).toBe("unknown");
    expect(from({})).toBe("unknown");
  });

  it("normalizes IPv4 and rejects impossible addresses", () => {
    expect(from({ "CF-Connecting-IP": "203.000.113.007" })).toBe("v4:203.0.113.7");
    expect(from({ "CF-Connecting-IP": "256.1.1.1" })).toBe("unknown");
    expect(from({ "CF-Connecting-IP": "1.2.3" })).toBe("unknown");
    expect(from({ "CF-Connecting-IP": "not an ip" })).toBe("unknown");
  });

  it("buckets IPv6 per /64", () => {
    expect(from({ "CF-Connecting-IP": "2001:db8:1:2:aaaa::1" })).toBe("v6:2001:db8:1:2");
    expect(from({ "CF-Connecting-IP": "2001:DB8:1:2:ffff:ffff:ffff:ffff" })).toBe("v6:2001:db8:1:2");
  });

  it.each([
    ["2001:db8::1", "2001:db8:0:0"],
    ["2001:0db8:0001:0002:0003:0004:0005:0006", "2001:db8:1:2"],
    ["::1", "0:0:0:0"],
    ["::ffff:192.0.2.1", "0:0:0:0"],
    ["fe80::1:2:3:4", "fe80:0:0:0"],
  ])("ipv6Prefix64(%s) = %s", (raw, expected) => {
    expect(ipv6Prefix64(raw)).toBe(expected);
  });

  it.each([["1:2:3:4:5:6:7"], ["1::2::3"], ["12345::1"], ["1.2.3.4"], ["g::1"], ["1:2:3:4:5:6:7:8:9"]])("ipv6Prefix64(%s) = null", (raw) => {
    expect(ipv6Prefix64(raw)).toBeNull();
  });

  it("derives distinct, key-dependent bucket digests", () => {
    const keyA = new Uint8Array(32).fill(1);
    const keyB = new Uint8Array(32).fill(2);
    expect(bucketDigest(keyA, "card|X")).toHaveLength(32);
    expect(bucketDigest(keyA, "card|X")).toEqual(bucketDigest(keyA, "card|X"));
    expect(bucketDigest(keyA, "card|X")).not.toEqual(bucketDigest(keyB, "card|X"));
    expect(bucketDigest(keyA, "card|X")).not.toEqual(bucketDigest(keyA, "src|X"));
  });
});

describe("Worker entry module", () => {
  it("exports only the default handler: workerd refuses non-handler named exports", () => {
    expect(Object.keys(entry)).toEqual(["default"]);
  });
});
