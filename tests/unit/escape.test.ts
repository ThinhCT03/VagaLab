import { describe, expect, it } from "vitest";
import { escapeHtml, html } from "../../worker/html/escape";

describe("escapeHtml", () => {
  it("escapes markup and quotes", () => {
    expect(escapeHtml(`<a href="x" onclick='y'>&</a>`)).toBe(
      "&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;&lt;/a&gt;",
    );
  });

  it("keeps Vietnamese text intact", () => {
    expect(escapeHtml("Nguyễn Văn An · Thiết kế")).toBe("Nguyễn Văn An · Thiết kế");
  });
});

describe("html tag", () => {
  it("escapes interpolations but not nested SafeHtml", () => {
    const inner = html`<b>${"<i>"}</b>`;
    expect(html`<p title="${'"x"'}">${inner}${7}</p>`.__safeHtml).toBe(
      '<p title="&quot;x&quot;"><b>&lt;i&gt;</b>7</p>',
    );
  });
});
