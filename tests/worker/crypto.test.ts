import { describe, expect, it } from "vitest";
import { Buffer } from "node:buffer";
import fixture from "../fixtures/pin-verifier-v1.json";
import { derivePinVerifier, verifyPin } from "../../worker/crypto/pin-verifier";

const pepper = new Uint8Array(Buffer.from(fixture.pepperHex, "hex"));

describe("scrypt-v1 in workerd matches the Node fixture", () => {
  for (const testCase of fixture.cases) {
    it(`derives the fixture verifier for PIN ${testCase.pin}`, async () => {
      const salt = new Uint8Array(Buffer.from(testCase.saltHex, "hex"));
      const verifier = await derivePinVerifier(testCase.pin, salt, pepper);
      expect(Buffer.from(verifier).toString("hex")).toBe(testCase.verifierHex);
    });
  }

  it("verifies the correct PIN and rejects a different one", async () => {
    const [first] = fixture.cases;
    if (!first) throw new Error("fixture has no cases");
    const salt = new Uint8Array(Buffer.from(first.saltHex, "hex"));
    const expected = new Uint8Array(Buffer.from(first.verifierHex, "hex"));
    expect(await verifyPin(first.pin, salt, pepper, expected)).toBe(true);
    expect(await verifyPin("12345", salt, pepper, expected)).toBe(false);
    expect(await verifyPin("999999", salt, pepper, expected)).toBe(false);
  });
});
