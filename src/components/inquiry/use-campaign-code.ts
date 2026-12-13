"use client";

import { useSyncExternalStore } from "react";
import { readCampaignCode } from "@/lib/inquiry";
import type { CampaignCode } from "@/lib/public-config";

/* The page URL never changes while a composer is mounted, so there is nothing to subscribe to. */
const noSubscription = () => () => {};
const readSearch = () => window.location.search;
const serverSearch = () => "";

/** The allowlisted `?ma=` campaign code for this page view, or null. Never stored. */
export function useCampaignCode(): CampaignCode | null {
  return readCampaignCode(useSyncExternalStore(noSubscription, readSearch, serverSearch));
}
