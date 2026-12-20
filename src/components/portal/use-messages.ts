import { useLocale } from "@/components/i18n/locale-provider";
import { portalMessages, type PortalMessages } from "./messages";

/** The portal's messages in the page's language. */
export function useMessages(): PortalMessages {
  return portalMessages(useLocale());
}
