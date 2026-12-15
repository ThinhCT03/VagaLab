import { describe, expect, it } from "vitest";
import { checkDestinationUrl, MAX_DESTINATION_LENGTH } from "../../shared/destination-url";

describe("checkDestinationUrl", () => {
  it.each([
    ["https://example.com", "https://example.com/", "example.com"],
    ["https://Example.COM/Path?q=A#Frag", "https://example.com/Path?q=A#Frag", "example.com"],
    ["HTTPS://example.org/work", "https://example.org/work", "example.org"],
    ["https://example.com:443/x", "https://example.com/x", "example.com"],
    ["https://bücher.example/", "https://xn--bcher-kva.example/", "xn--bcher-kva.example"],
    ["https://example.com/a b".replace(" ", "%20"), "https://example.com/a%20b", "example.com"],
    ["https://example.com/đường", "https://example.com/%C4%91%C6%B0%E1%BB%9Dng", "example.com"],
    ["https://sub.example.co.uk/p", "https://sub.example.co.uk/p", "sub.example.co.uk"],
    ["https://ex%61mple.com/", "https://example.com/", "example.com"],
  ])("accepts %s as %s", (raw, url, host) => {
    expect(checkDestinationUrl(raw)).toEqual({ ok: true, url, host });
  });

  it.each([
    ["", "EMPTY"],
    ["http://example.com", "NOT_HTTPS"],
    ["javascript:alert(1)", "NOT_HTTPS"],
    ["data:text/html,hi", "NOT_HTTPS"],
    ["ftp://example.com", "NOT_HTTPS"],
    ["example.com", "MALFORMED"],
    ["//example.com", "MALFORMED"],
    ["https:/example.com", "MALFORMED"],
    ["https:\\\\example.com", "MALFORMED"],
    ["https://", "MALFORMED"],
    ["https://user:pass@example.com", "CREDENTIALS"],
    ["https://user@example.com", "CREDENTIALS"],
    ["https://@example.com", "CREDENTIALS"],
    ["https://example.com:8443/", "PORT"],
    ["https://example.com:80/", "PORT"],
    ["https://127.0.0.1/", "IP_ADDRESS"],
    ["https://2130706433/", "IP_ADDRESS"],
    ["https://0x7f.1/", "IP_ADDRESS"],
    ["https://[::1]/", "IP_ADDRESS"],
    ["https://[2001:db8::1]/", "IP_ADDRESS"],
    ["https://10.0.0.1/", "IP_ADDRESS"],
    ["https://localhost/", "LOCAL_HOST"],
    ["https://foo.localhost/", "LOCAL_HOST"],
    ["https://printer.local/", "LOCAL_HOST"],
    ["https://nas.home.arpa/", "LOCAL_HOST"],
    ["https://svc.internal/", "LOCAL_HOST"],
    ["https://site.test/", "LOCAL_HOST"],
    ["https://x.invalid/", "LOCAL_HOST"],
    ["https://intranet/", "LOCAL_HOST"],
    ["https://router/", "INVALID_HOST"],
    ["https://example.com./", "INVALID_HOST"],
    ["https://-bad.example.com/", "INVALID_HOST"],
    ["https://exa_mple.com/", "INVALID_HOST"],
    // The URL parser reads a numeric last label as IPv4 and fails.
    ["https://example.123/", "MALFORMED"],
    ["https://vagalab.vn/t/8X92AZ", "OWN_DOMAIN"],
    ["https://VAGALAB.VN/t/8X92AZ", "OWN_DOMAIN"],
    ["https://www.vagalab.vn/", "OWN_DOMAIN"],
    ["https://example.com/\u0000", "CONTROL_CHARACTERS"],
    ["https://example.com/\npath", "CONTROL_CHARACTERS"],
    [" https://example.com", "CONTROL_CHARACTERS"],
    ["https://example.com/​hidden", "CONTROL_CHARACTERS"],
    ["https://example.com/‮evil", "CONTROL_CHARACTERS"],
    ["https://exa\tmple.com", "CONTROL_CHARACTERS"],
  ])("refuses %j (%s)", (raw, problem) => {
    expect(checkDestinationUrl(raw)).toEqual({ ok: false, problem });
  });

  it("refuses a non-string", () => {
    expect(checkDestinationUrl(42)).toEqual({ ok: false, problem: "EMPTY" });
    expect(checkDestinationUrl(null)).toEqual({ ok: false, problem: "EMPTY" });
  });

  it("refuses the app's own host and its subdomains", () => {
    expect(checkDestinationUrl("https://staging.example.net/t/8X92AZ", ["staging.example.net"])).toEqual({ ok: false, problem: "OWN_DOMAIN" });
    expect(checkDestinationUrl("https://a.staging.example.net/", ["STAGING.example.net"])).toEqual({ ok: false, problem: "OWN_DOMAIN" });
    expect(checkDestinationUrl("https://notstaging.example.net/", ["staging.example.net"]).ok).toBe(true);
  });

  it("caps the raw and the canonical length at 2,048", () => {
    const base = "https://example.com/";
    expect(checkDestinationUrl(base + "a".repeat(MAX_DESTINATION_LENGTH - base.length)).ok).toBe(true);
    expect(checkDestinationUrl(base + "a".repeat(MAX_DESTINATION_LENGTH - base.length + 1))).toEqual({ ok: false, problem: "TOO_LONG" });
    // Percent-encoding grows the canonical form past the cap.
    expect(checkDestinationUrl(base + "đ".repeat(700))).toEqual({ ok: false, problem: "TOO_LONG" });
  });

  it("is idempotent on its own output", () => {
    for (const raw of ["https://Example.COM/Path?q=A#Frag", "https://bücher.example/ü"]) {
      const first = checkDestinationUrl(raw);
      if (!first.ok) throw new Error("expected ok");
      expect(checkDestinationUrl(first.url)).toEqual(first);
    }
  });
});
