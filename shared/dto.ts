import type { CardMode, CardStatus } from "./card-state.ts";

/**
 * Response shapes from docs/API.md. These types carry no credential material by construction:
 * there is no field for a PIN, verifier, salt, scheme, pepper version, session token or auth epoch,
 * and no operator data (lifecycle, batch, QA). Worker mappers build them field by field.
 */

export type BioLink = { label: string; url: string };

export type BioVietQr = { bankBin: string; accountNo: string; accountName: string };

export type BioProfile = {
  displayName: string;
  role?: string;
  bio?: string;
  links: BioLink[];
  vietQr?: BioVietQr;
};

/** GET /api/cards/{id}: the owner's own card, Unix seconds, nulls for absent values. */
export type OwnerCardDto = {
  cardId: string;
  revision: number;
  status: CardStatus;
  suspended: boolean;
  mode: CardMode | null;
  targetUrl: string | null;
  bio: BioProfile | null;
  lostPhone: string | null;
  lostNote: string | null;
  tapCount: number;
  consentVersion: string | null;
  consentAt: number | null;
  bankConsentAt: number | null;
};

/** Exact key list of OwnerCardDto, in API.md order. Tests compare responses against it. */
export const OWNER_CARD_DTO_KEYS = [
  "cardId",
  "revision",
  "status",
  "suspended",
  "mode",
  "targetUrl",
  "bio",
  "lostPhone",
  "lostNote",
  "tapCount",
  "consentVersion",
  "consentAt",
  "bankConsentAt",
] as const satisfies readonly (keyof OwnerCardDto)[];

/**
 * What GET /t/{id} may use (slice 5). Only the current public fields of one state: a LOST card
 * exposes only recovery details, an ACTIVE card never exposes recovery details.
 */
export type PublicResolution =
  | { kind: "NOT_FOUND" }
  | { kind: "SETUP"; cardId: string }
  | { kind: "REDIRECT"; cardId: string; revision: number; targetUrl: string }
  | { kind: "BIO"; cardId: string; revision: number; bio: BioProfile }
  | { kind: "LOST"; cardId: string; revision: number; lostPhone: string; lostNote: string | null };

/** Session summary returned by the auth endpoints. */
export type SessionDto = { cardId: string; expiresAt: number };
