import { describe, expect, it } from "vitest";
import { normalizeCardId } from "../../../shared/card-id";
import { EXIT, OperatorError } from "../../../scripts/operator/errors.ts";
import {
  MAX_COLLISION_ROUNDS,
  generateCardId,
  generatePin,
  generateSalt,
  generateUniqueCardIds,
  secureRandom,
} from "../../../scripts/operator/generate.ts";
import { idBytes, scriptedRandom } from "../../support/operator";

const nothingTaken = async () => new Set<string>();

describe("synthetic identifier generation", () => {
  it("produces canonical six-character card IDs from the 32-symbol alphabet", () => {
    for (let i = 0; i < 2000; i++) {
      const id = generateCardId(secureRandom);
      expect(normalizeCardId(id)).toBe(id);
    }
  });

  it("maps every byte value onto the alphabet uniformly (256 is a multiple of 32)", () => {
    const counts = new Map<string, number>();
    for (let b = 0; b < 256; b++) {
      const id = generateCardId(scriptedRandom({ bytes: [new Uint8Array(6).fill(b)] }));
      counts.set(id[0] ?? "", (counts.get(id[0] ?? "") ?? 0) + 1);
    }
    expect(counts.size).toBe(32);
    expect(new Set(counts.values())).toEqual(new Set([8]));
  });

  it("keeps PIN leading zeroes and covers the whole range", () => {
    expect(generatePin(scriptedRandom({ ints: [42] }))).toBe("000042");
    expect(generatePin(scriptedRandom({ ints: [0] }))).toBe("000000");
    expect(generatePin(scriptedRandom({ ints: [999_999] }))).toBe("999999");
    for (let i = 0; i < 500; i++) expect(generatePin(secureRandom)).toMatch(/^[0-9]{6}$/);
  });

  it("draws independent 16-byte salts", () => {
    const salts = new Set(Array.from({ length: 200 }, () => Buffer.from(generateSalt(secureRandom)).toString("hex")));
    expect(salts.size).toBe(200);
    expect(generateSalt(secureRandom).byteLength).toBe(16);
  });

  it("returns distinct IDs for a full pilot batch", async () => {
    const { cardIds } = await generateUniqueCardIds(100, secureRandom, nothingTaken);
    expect(new Set(cardIds).size).toBe(100);
  });

  it("regenerates a duplicate inside the batch", async () => {
    const rng = scriptedRandom({ bytes: [idBytes("AAAAAA"), idBytes("AAAAAA"), idBytes("BBBBBB")] });
    const result = await generateUniqueCardIds(2, rng, nothingTaken);
    expect(result.cardIds.sort()).toEqual(["AAAAAA", "BBBBBB"]);
    expect(result.regenerated).toBe(1);
  });

  it("regenerates IDs that already exist in the database, retired ones included", async () => {
    const rng = scriptedRandom({ bytes: [idBytes("CCCCCC"), idBytes("DDDDDD"), idBytes("EEEEEE")] });
    const taken = new Set(["CCCCCC"]);
    const result = await generateUniqueCardIds(2, rng, async (ids) => new Set(ids.filter((id) => taken.has(id))));
    expect(result.cardIds.sort()).toEqual(["DDDDDD", "EEEEEE"]);
    expect(result.regenerated).toBe(1);
  });

  it("gives up with a conflict instead of looping when every candidate collides", async () => {
    let lookups = 0;
    const everythingTaken = async (ids: readonly string[]) => {
      lookups++;
      return new Set(ids);
    };
    const error = await generateUniqueCardIds(3, secureRandom, everythingTaken).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(OperatorError);
    expect((error as OperatorError).exitCode).toBe(EXIT.CONFLICT);
    expect(lookups).toBe(MAX_COLLISION_ROUNDS);
  });
});
