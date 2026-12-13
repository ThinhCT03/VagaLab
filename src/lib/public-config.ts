/**
 * Public, build-time configuration. Values are inlined by Next at build; rebuild after changes.
 * Never put secrets here. Unverified or malformed channels are hidden rather than shown as placeholders.
 */

const CHANNEL_HOSTS = {
  zalo: ["zalo.me"],
  messenger: ["m.me"],
} as const;

export type ContactChannel = keyof typeof CHANNEL_HOSTS;

/** Accepts only plain HTTPS URLs on the channel's allow-listed hosts. Returns null otherwise. */
export function parseChannelUrl(channel: ContactChannel, raw: string | undefined): string | null {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  const allowed: readonly string[] = CHANNEL_HOSTS[channel];
  if (!allowed.includes(url.hostname.toLowerCase())) return null;
  return url.toString();
}

export type PublicConfig = {
  contact: Record<ContactChannel, string | null>;
  /** Purchasing stays disabled until hardware, economics and service terms pass (docs/ROADMAP.md). */
  salesEnabled: false;
  /** LED illumination claims stay disabled until measured (docs/HARDWARE.md). */
  ledClaimsEnabled: false;
};

export const publicConfig: PublicConfig = {
  contact: {
    zalo: parseChannelUrl("zalo", process.env.NEXT_PUBLIC_ZALO_URL),
    messenger: parseChannelUrl("messenger", process.env.NEXT_PUBLIC_MESSENGER_URL),
  },
  salesEnabled: false,
  ledClaimsEnabled: false,
};

export function hasAnyContactChannel(config: PublicConfig = publicConfig): boolean {
  return Object.values(config.contact).some((url) => url !== null);
}
