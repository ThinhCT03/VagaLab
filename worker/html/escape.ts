const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Escapes text for HTML element content and quoted attribute values. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c] ?? c);
}

/** Marker type for HTML produced by the `html` template tag. */
export type SafeHtml = { readonly __safeHtml: string };

/** Tagged template that escapes every interpolation unless it is already SafeHtml. */
export function html(strings: TemplateStringsArray, ...values: ReadonlyArray<string | number | SafeHtml>): SafeHtml {
  let out = strings[0] ?? "";
  values.forEach((value, i) => {
    out += typeof value === "object" ? value.__safeHtml : escapeHtml(String(value));
    out += strings[i + 1] ?? "";
  });
  return { __safeHtml: out };
}
