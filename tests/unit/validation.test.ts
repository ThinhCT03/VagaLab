import { describe, expect, it } from "vitest";
import { normalizeCardId } from "../../shared/card-id";
import { isValidPinFormat } from "../../shared/pin";

describe("normalizeCardId", () => {
  it.each([
    ["8X92AZ", "8X92AZ"],
    ["  8x92az ", "8X92AZ"],
    ["zzzzzz", "ZZZZZZ"],
  ])("normalizes %j", (raw, expected) => {
    expect(normalizeCardId(raw)).toBe(expected);
  });

  it.each([
    ["excluded 0", "8X920Z"],
    ["excluded 1", "8X921Z"],
    ["excluded I", "8X92IZ"],
    ["excluded O", "8X92OZ"],
    ["too short", "8X92A"],
    ["too long", "8X92AZZ"],
    ["inner space", "8X9 2AZ"],
    ["non-ASCII letter", "8X92Aẞ"],
    ["fullwidth letter", "8X92AＺ"],
    ["dotless i folding", "8X92ız"],
    ["number", 892],
    ["null", null],
  ])("rejects %s", (_label, raw) => {
    expect(normalizeCardId(raw)).toBeNull();
  });
});

describe("isValidPinFormat", () => {
  it("accepts six ASCII digits including leading zeroes", () => {
    expect(isValidPinFormat("000000")).toBe(true);
    expect(isValidPinFormat("012345")).toBe(true);
  });

  it.each([["12345"], ["1234567"], ["12345a"], ["١٢٣٤٥٦"], [" 12345"], [123456], [null]])("rejects %j", (raw) => {
    expect(isValidPinFormat(raw)).toBe(false);
  });
});
