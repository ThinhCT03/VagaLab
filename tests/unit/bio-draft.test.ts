import { describe, expect, it } from "vitest";
import { checkBio } from "../../shared/bio";
import { bioDraftFrom, readBioDraft } from "../../src/components/portal/bio-draft";

describe("portal Bio draft", () => {
  it("omits blank optional fields and blank rows, and produces exactly what the API accepts", () => {
    const draft = {
      displayName: " An ",
      role: " ",
      bio: "",
      links: [
        { id: 1, label: "", url: " " },
        { id: 4, label: " Blog ", url: " https://EXAMPLE.com " },
      ],
    };
    const { bio, errors } = readBioDraft(draft, []);
    expect(errors).toEqual({});
    expect(bio).toEqual({ displayName: "An", links: [{ label: "Blog", url: "https://example.com/" }] });
    expect(checkBio(bio, [])).toEqual({ ok: true, bio });
    expect(readBioDraft(bioDraftFrom(bio), [])).toEqual({ bio, errors: {} });
  });

  it("reports errors by row id, so removing another row does not move them", () => {
    const links = [
      { id: 2, label: "x", url: "http://example.com" },
      { id: 7, label: "", url: "https://example.com" },
    ];
    const { errors } = readBioDraft({ displayName: "", role: "r".repeat(81), bio: "", links }, []);
    expect(Object.keys(errors)).toEqual(["displayName", "role", "links.2.url", "links.7.label"]);
  });
});
