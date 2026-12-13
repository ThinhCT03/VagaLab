import type { CardMode, CardStatus } from "../../shared/card-state";

/**
 * Internal row types. These may carry credential material and never leave worker/db or
 * worker/auth (an ESLint rule enforces the import boundary). Routes receive DTOs from shared/dto.
 */

/** Everything needed to check a PIN for one ISSUED card, read in a single primary query. */
export type CredentialRow = {
  cardId: string;
  pinHash: Uint8Array;
  pinSalt: Uint8Array;
  pinScheme: string;
  pepperVersion: number;
  authEpoch: number;
  revision: number;
  suspended: boolean;
};

/** Owner-visible configuration columns of an ISSUED card. No credential or operator columns. */
export type OwnerCardRow = {
  cardId: string;
  revision: number;
  status: CardStatus;
  suspended: boolean;
  mode: CardMode | null;
  targetUrl: string | null;
  bioJson: string | null;
  lostPhone: string | null;
  lostNote: string | null;
  tapCount: number;
  consentVersion: string | null;
  consentAt: number | null;
  bankConsentAt: number | null;
};
