import { describe, expect, it } from "vitest";
import { Buffer } from "node:buffer";
import fixture from "../fixtures/pin-verifier-v1.json";
import { SCRYPT_V1, decodeHexSecret, derivePinVerifier, verifyPin } from "../../worker/crypto/pin-verifier";

const pepper = new Uint8Array(Buffer.from(fixture.pepperHex, "hex"));
const hexBytes = (hex: string) => new Uint8Array(Buffer.from(hex, "hex"));

describe("scrypt-v1 in Node matches the fixture", () => {
  it("uses the documented parameters", () => {
    expect(fixture.params).toEqual({ N: SCRYPT_V1.N, r: SCRYPT_V1.r, p: SCRYPT_V1.p, keyLength: SCRYPT_V1.keyLength });
  });

  for (const testCase of fixture.cases) {
    it(`derives the fixture verifier for PIN ${testCase.pin}`, async () => {
      const verifier = await derivePinVerifier(testCase.pin, hexBytes(testCase.saltHex), pepper);
      expect(Buffer.from(verifier).toString("hex")).toBe(testCase.verifierHex);
    });
  }

  it("distinguishes leading zeroes", async () => {
    const salt = hexBytes("000102030405060708090a0b0c0d0e0f");
    const withZero = await derivePinVerifier("012345", salt, pepper);
    expect(await verifyPin("12345", salt, pepper, withZero)).toBe(false);
    expect(await verifyPin("123450", salt, pepper, withZero)).toBe(false);
    expect(await verifyPin("012345", salt, pepper, withZero)).toBe(true);
  });

  it("depends on the pepper", async () => {
    const [first] = fixture.cases;
    if (!first) throw new Error("fixture has no cases");
    const otherPepper = new Uint8Array(32).fill(7);
    expect(await verifyPin(first.pin, hexBytes(first.saltHex), otherPepper, hexBytes(first.verifierHex))).toBe(false);
  });

  it("rejects invalid inputs instead of weakening the KDF", async () => {
    const salt = new Uint8Array(16);
    await expect(derivePinVerifier("12345", salt, pepper)).rejects.toThrow(TypeError);
    await expect(derivePinVerifier("123456", new Uint8Array(8), pepper)).rejects.toThrow(TypeError);
    await expect(derivePinVerifier("123456", salt, new Uint8Array(16))).rejects.toThrow(TypeError);
  });

  it("records local Node derivation time for reference", async () => {
    const start = performance.now();
    await derivePinVerifier("123456", new Uint8Array(16), pepper);
    const elapsed = performance.now() - start;
    // Informational only. Worker CPU must be measured on staging (docs/SECURITY.md).
    console.info(`scrypt-v1 Node derivation: ${elapsed.toFixed(1)} ms`);
    expect(elapsed).toBeGreaterThan(0);
  });
});

describe("pepper handoff bytes (docs/STAGING.md, staging pepper handoff)", () => {
  // The pepper file is 64 hex characters plus "\n". Measured locally on 2026-12-15 with a capture
  // process in place of Wrangler: Git Bash "<" and cmd "<" deliver the file's exact bytes; Windows
  // PowerShell 5.1 "Get-Content -Raw | npx ..." delivers them plus "\r\n". Wrangler trims trailing
  // whitespace (trimEnd, per its public source; not verified against the installed copy).
  const file = `${fixture.pepperHex}\n`;
  const received = {
    redirect: file,
    windowsPowerShellPipe: `${file}\r\n`,
    bomPrefixed: `\uFEFF${file}`,
  };

  it("decodes every delivered form, before or after Wrangler's trimEnd, to the same pepper", () => {
    for (const value of Object.values(received)) {
      expect(decodeHexSecret(value)).toEqual(pepper);
      expect(decodeHexSecret(value.trimEnd())).toEqual(pepper);
    }
    expect(decodeHexSecret(fixture.pepperHex.toUpperCase())).toEqual(pepper);
  });

  it("fails closed on anything that changes the value itself", () => {
    const hex = fixture.pepperHex;
    for (const broken of [hex.slice(0, -2), `${hex.slice(0, 10)} ${hex.slice(10)}`, `${hex}0`, `"${hex}"`, Buffer.from(hex, "utf16le").toString("latin1")]) {
      expect(decodeHexSecret(broken)).toBeNull();
    }
  });
});
