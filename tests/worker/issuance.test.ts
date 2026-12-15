import { env, exports } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import type { OperatorEventKind } from "../../shared/card-state";
import { manifestSha256 } from "../../shared/manifest";
import type { Statement } from "../../scripts/operator/db/port";
import { cardEventStatement, importStatements, reconcileStatement } from "../../scripts/operator/db/queries";
import { verifyPin } from "../../worker/crypto/pin-verifier";
import { readResolution } from "../../worker/db/cards";
import { readCredential } from "../../worker/db/credentials";
import { FIXTURE_CREDENTIAL, insertSession, nextCardIds, syntheticTokenHash } from "../fixtures/cards";
import { d1Runner } from "../support/sql-runner";

/**
 * Slice 3C end to end in workerd: a synthetic batch goes through the operator tooling's own SQL
 * (import, reconcile, QA, issue, quarantine, suspend, retire) into local D1, then the Worker's data
 * layer and routes are checked against it. Only ISSUED, unsuspended cards resolve and only ISSUED
 * cards have a credential; every other lifecycle looks exactly like an unknown ID. Until slice 5
 * wired resolution into /t/{id} (slice 5), only the ISSUED unsuspended card leaves the generic 404.
 */
const BATCH = "B0-901";
const ACTOR = "op-synthetic";
const NOT_ISSUED = "2A2A2A"; // never imported: the "unknown ID" reference
let ids: { issued: string; provisioned: string; quarantined: string; retired: string; suspended: string };

async function run(statements: readonly Statement[]): Promise<void> {
  await env.DB.batch(
    statements.map((s) => env.DB.prepare(s.sql).bind(...s.params.map((p) => (p instanceof Uint8Array ? p.slice().buffer : p)))),
  );
}

const event = (kind: OperatorEventKind, cardId: string, reasonCode: string | null = null) =>
  cardEventStatement({ kind, batchId: BATCH, cardId, actor: ACTOR, reasonCode });

beforeAll(async () => {
  const cardIds = [...nextCardIds(5)].sort();
  const [issued, provisioned, quarantined, retired, suspended] = cardIds as [string, string, string, string, string];
  ids = { issued, provisioned, quarantined, retired, suspended };
  const hash = await manifestSha256({ batchId: BATCH, sku: "VL-SC1", hwRevision: "1.0", cardIds });
  await run(
    importStatements({
      batchId: BATCH,
      sku: "VL-SC1",
      hwRevision: "1.0",
      hwLabel: "Signature NFC Card rev 1.0 (synthetic local)",
      manifestSha256: hash,
      pinScheme: "scrypt-v1",
      pepperVersion: 1,
      actor: ACTOR,
      cards: cardIds.map((cardId) => ({ cardId, salt: FIXTURE_CREDENTIAL.salt, verifier: FIXTURE_CREDENTIAL.verifier })),
    }),
  );
  await run([reconcileStatement(BATCH, ACTOR)]);
  for (const cardId of [issued, retired, suspended]) await run([event("QA_PASSED", cardId), event("CARD_ISSUED", cardId)]);
  await run([event("QA_FAILED", quarantined, "NFC_NO_READ")]);
  await insertSession(d1Runner(env.DB), retired, syntheticTokenHash(901), Math.floor(Date.now() / 1000) + 3600);
  await run([event("CARD_RETIRED", retired, "RETURNED"), event("CARD_SUSPENDED", suspended, "ABUSE_REPORT")]);
});

function fetchTap(cardId: string): Promise<Response> {
  return exports.default.fetch(new Request(`http://localhost:8787/t/${cardId}`, { redirect: "manual" }));
}

describe("synthetic batch → ISSUED through operator events", () => {
  it("leaves the cards in the expected lifecycles with one event per action", async () => {
    const rows = await env.DB.prepare("SELECT card_id, lifecycle, suspended FROM cards WHERE batch_id = ?1 ORDER BY card_id").bind(BATCH).all();
    const byId = Object.fromEntries((rows.results ?? []).map((r) => [r.card_id, `${r.lifecycle}${r.suspended ? "+suspended" : ""}`]));
    expect(byId).toEqual({
      [ids.issued]: "ISSUED",
      [ids.provisioned]: "PROVISIONED",
      [ids.quarantined]: "QUARANTINED",
      [ids.retired]: "RETIRED",
      [ids.suspended]: "ISSUED+suspended",
    });
    const sessions = await env.DB.prepare("SELECT count(*) AS n FROM sessions WHERE card_id = ?1").bind(ids.retired).first();
    expect(sessions).toEqual({ n: 0 });
  });

  it("resolves only the ISSUED, unsuspended card, as the first-use setup", async () => {
    expect(await readResolution(env.DB, ids.issued)).toEqual({ kind: "SETUP", cardId: ids.issued });
    for (const cardId of [ids.provisioned, ids.quarantined, ids.retired, ids.suspended, NOT_ISSUED]) {
      expect(await readResolution(env.DB, cardId), cardId).toEqual({ kind: "NOT_FOUND" });
    }
  });

  it("serves a credential only for ISSUED cards, and a retired card's PIN no longer verifies", async () => {
    const issued = await readCredential(env.DB, ids.issued);
    expect(issued).not.toBeNull();
    expect(await verifyPin(FIXTURE_CREDENTIAL.pin, issued!.pinSalt, FIXTURE_CREDENTIAL.pepper, issued!.pinHash)).toBe(true);
    expect((await readCredential(env.DB, ids.suspended))?.suspended).toBe(true);
    for (const cardId of [ids.provisioned, ids.quarantined, ids.retired, NOT_ISSUED]) expect(await readCredential(env.DB, cardId), cardId).toBeNull();

    const retired = await env.DB.prepare("SELECT pin_hash, pin_salt FROM cards WHERE card_id = ?1").bind(ids.retired).first<{ pin_hash: number[]; pin_salt: number[] }>();
    expect(await verifyPin(FIXTURE_CREDENTIAL.pin, new Uint8Array(retired!.pin_salt), FIXTURE_CREDENTIAL.pepper, new Uint8Array(retired!.pin_hash))).toBe(false);
  });

  it("sends only the ISSUED card to setup; every other lifecycle gets the same generic 404 as an unknown ID", async () => {
    const reference = await fetchTap(NOT_ISSUED);
    const referenceBody = await reference.text();
    expect(reference.status).toBe(404);
    const setup = await fetchTap(ids.issued);
    expect(setup.status).toBe(302);
    expect(setup.headers.get("Location")).toBe(`/manage?cardId=${ids.issued}&setup=1`);
    for (const cardId of [ids.provisioned, ids.quarantined, ids.retired, ids.suspended]) {
      const response = await fetchTap(cardId);
      expect(response.status, cardId).toBe(404);
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
      expect(await response.text()).toBe(referenceBody);
    }
  });
});
