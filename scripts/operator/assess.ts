import { type ImportAssessment, assessImport } from "../../shared/manifest.ts";
import type { MaterialCard } from "./artifacts.ts";
import { bytesEqual, bytesToHex } from "./db/port.ts";
import type { Observation } from "./db/queries.ts";
import { EXIT, OperatorError } from "./errors.ts";
import type { PlanFile } from "./plan.ts";

/**
 * Compares a local plan with what the database holds. assessImport() (shared/manifest.ts) does
 * not receive the observed batch ID or purpose, so those, and everything else reconciliation
 * depends on, are checked explicitly here first:
 *
 *   observed batch ID = requested · purpose SYNTHETIC · SKU · revision · planned count · card ID
 *   set · stored manifest hash · BATCH_IMPORTED present · cards PROVISIONED/UNCLAIMED, no sessions
 *   · credential scheme, pepper version, salt and verifier equal to the sealed import material
 *
 * Any failed check gives MISMATCH (or INCOMPLETE for missing rows, as assessImport defines it);
 * a non-synthetic purpose is refused outright. Problem texts carry no credential material.
 */
export type Verdict = { assessment: ImportAssessment; problems: string[] };

export async function evaluate(plan: PlanFile, observation: Observation, material: readonly MaterialCard[] | null): Promise<Verdict> {
  if (observation.kind === "absent") return { assessment: "ABSENT", problems: [] };
  const { batch, cards } = observation;

  if (batch.batchId !== plan.batchId) {
    return { assessment: "MISMATCH", problems: [`observed batch ID ${batch.batchId.slice(0, 16)} differs from requested ${plan.batchId}`] };
  }
  if (batch.purpose !== "SYNTHETIC") {
    throw new OperatorError(EXIT.REFUSED, `${plan.batchId} has purpose ${batch.purpose.slice(0, 16)}, not SYNTHETIC: this tooling never touches it.`);
  }
  if (batch.state === "VOID") return { assessment: "VOID", problems: ["batch was voided"] };

  const problems: string[] = [];
  if (batch.sku !== plan.sku) problems.push("SKU differs from plan");
  if (batch.hwRevision !== plan.hwRevision) problems.push("hardware revision differs from plan");
  if (batch.plannedCount !== plan.count) problems.push(`planned count ${batch.plannedCount} differs from plan ${plan.count}`);
  if (bytesToHex(batch.manifestSha256) !== plan.manifestSha256) problems.push("stored manifest SHA-256 differs from plan");

  const planned = new Set(plan.cardIds);
  const extra = cards.filter((card) => !planned.has(card.cardId)).map((card) => card.cardId);
  if (extra.length > 0) problems.push(`unplanned card IDs in batch: ${extra.slice(0, 5).join(", ")}`);

  if (batch.state === "IMPORTED") {
    const notFresh = cards.filter((card) => card.lifecycle !== "PROVISIONED" || card.status !== "UNCLAIMED");
    if (notFresh.length > 0) problems.push(`cards not PROVISIONED/UNCLAIMED: ${notFresh.slice(0, 5).map((c) => c.cardId).join(", ")}`);
    if (observation.sessionCount > 0) problems.push("sessions exist for cards in this batch");
    const schemeDrift = cards.filter((card) => card.pinScheme !== plan.pinScheme || card.pepperVersion !== plan.pepperVersion);
    if (schemeDrift.length > 0) problems.push(`credential scheme differs for: ${schemeDrift.slice(0, 5).map((c) => c.cardId).join(", ")}`);
    if (material !== null) {
      const byId = new Map(material.map((card) => [card.cardId, card]));
      const drift = cards.filter((card) => {
        const expected = byId.get(card.cardId);
        return expected === undefined || !bytesEqual(expected.salt, card.pinSalt) || !bytesEqual(expected.verifier, card.pinHash);
      });
      if (drift.length > 0) problems.push(`stored credentials differ from the plan for: ${drift.slice(0, 5).map((c) => c.cardId).join(", ")}`);
    }
  }

  const assessed = await assessImport(
    { batchId: plan.batchId, sku: plan.sku, hwRevision: plan.hwRevision, cardIds: plan.cardIds },
    {
      sku: batch.sku,
      hwRevision: batch.hwRevision,
      plannedCount: batch.plannedCount,
      manifestSha256: batch.manifestSha256,
      state: batch.state,
      importRecorded: observation.importRecorded,
      cardIds: cards.map((card) => card.cardId),
    },
  );
  if (problems.length > 0) return { assessment: "MISMATCH", problems };
  if (assessed === "INCOMPLETE") {
    const missing = plan.count - cards.length;
    return {
      assessment: "INCOMPLETE",
      problems: [missing > 0 ? `${missing} planned card(s) missing` : "BATCH_IMPORTED event missing"],
    };
  }
  if (assessed === "MISMATCH") return { assessment: "MISMATCH", problems: ["manifest assessment failed"] };
  // The explicit checks above cover the import event, so COMMITTED/RECONCILED here are confirmed.
  if ((assessed === "COMMITTED" || assessed === "RECONCILED") && !observation.importRecorded) {
    return { assessment: "INCOMPLETE", problems: ["BATCH_IMPORTED event missing"] };
  }
  return { assessment: assessed, problems: [] };
}
