import { checkText } from "../../../shared/bio";
import { BIO_LIMITS } from "../../../shared/bio-limits";
import { checkDestinationUrl } from "../../../shared/destination-url";
import type { BioProfile } from "@shared/dto";
import { portalMessages, type PortalMessages } from "./messages";

/** A Bio being edited. Rows keep an id so removing one never moves another row's focus or error. */
export type LinkDraft = { id: number; label: string; url: string };
export type BioDraft = { displayName: string; role: string; bio: string; links: LinkDraft[] };

export function bioDraftFrom(bio: BioProfile | null): BioDraft {
  return {
    displayName: bio?.displayName ?? "",
    role: bio?.role ?? "",
    bio: bio?.bio ?? "",
    links: (bio?.links ?? []).map((link, index) => ({ id: index + 1, ...link })),
  };
}

/** Error text by field: "displayName", "role", "bio", "links.<row id>.label" or "links.<row id>.url". */
export type BioErrors = Record<string, string>;

/**
 * The profile exactly as the Worker would store it, or the errors by field, using the same rules.
 * Optional fields left blank are omitted, and a completely blank link row is ignored.
 */
export function readBioDraft(
  draft: BioDraft,
  blockedHosts: readonly string[],
  { DESTINATION_PROBLEM, TEXT_PROBLEM }: Pick<PortalMessages, "DESTINATION_PROBLEM" | "TEXT_PROBLEM"> = portalMessages("vi"),
): { bio: BioProfile; errors: BioErrors } {
  const errors: BioErrors = {};
  const text = (raw: string, field: string, limits: { min: number; max: number }): string => {
    const check = checkText(raw, limits);
    if (check.ok) return check.value;
    errors[field] = TEXT_PROBLEM[check.problem];
    return raw.trim();
  };
  const bio: BioProfile = { displayName: text(draft.displayName, "displayName", BIO_LIMITS.displayName), links: [] };
  if (draft.role.trim() !== "") bio.role = text(draft.role, "role", BIO_LIMITS.role);
  if (draft.bio.trim() !== "") bio.bio = text(draft.bio, "bio", BIO_LIMITS.bio);
  for (const row of draft.links) {
    if (row.label.trim() === "" && row.url.trim() === "") continue;
    const label = text(row.label, `links.${row.id}.label`, BIO_LIMITS.linkLabel);
    const url = checkDestinationUrl(row.url.trim(), blockedHosts);
    if (!url.ok) errors[`links.${row.id}.url`] = DESTINATION_PROBLEM[url.problem];
    bio.links.push({ label, url: url.ok ? url.url : row.url.trim() });
  }
  return { bio, errors };
}
