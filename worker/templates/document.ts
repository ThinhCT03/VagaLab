import { html, type SafeHtml } from "../html/escape";
import { WORKER_CSS } from "./styles";

/** Vietnamese by default; English only when the visitor follows the language link (?lang=en). */
export type PageLocale = "vi" | "en";

export function pageLocale(url: URL): PageLocale {
  return url.searchParams.get("lang") === "en" ? "en" : "vi";
}

type DocumentOptions = {
  title: string;
  locale: PageLocale;
  body: SafeHtml;
};

/** Full HTML document for Worker-rendered pages. All dynamic values are escaped by the html tag. */
export function renderDocument({ title, locale, body }: DocumentOptions): string {
  return html`<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<meta name="theme-color" content="#0B0C0E">
<meta name="theme-color" content="#FAF9F6" media="(prefers-color-scheme:light)">
<title>${title} · VagaLab</title>
<style>${{ __safeHtml: WORKER_CSS }}</style>
</head>
<body>${body}</body>
</html>`.__safeHtml;
}
