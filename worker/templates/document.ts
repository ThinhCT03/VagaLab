import { html, type SafeHtml } from "../html/escape";
import { WORKER_CSS } from "./styles";

type DocumentOptions = {
  title: string;
  body: SafeHtml;
};

/** Full HTML document for Worker-rendered pages. All dynamic values are escaped by the html tag. */
export function renderDocument({ title, body }: DocumentOptions): string {
  return html`<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>${title} · VagaLab</title>
<style>${{ __safeHtml: WORKER_CSS }}</style>
</head>
<body>${body}</body>
</html>`.__safeHtml;
}
