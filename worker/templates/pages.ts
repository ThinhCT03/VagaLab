import { html } from "../html/escape";
import { type PageLocale, renderDocument } from "./document";

/** Generic branded 404. Reveals nothing about whether a card exists, is suspended or is malformed. */
export function renderNotFoundPage(locale: PageLocale = "vi"): string {
  const en = locale === "en";
  return renderDocument({
    locale,
    title: en ? "Not found" : "Không tìm thấy",
    body: html`<main>
<p class="mono">404</p>
<h1>${en ? "Page not found" : "Không tìm thấy trang"}</h1>
<p>${en ? "This address does not exist or is not available right now." : "Đường dẫn không tồn tại hoặc hiện không khả dụng."}</p>
<a href="${en ? "/en" : "/"}">${en ? "Go to the VagaLab home page" : "Về trang chủ VagaLab"}</a>
</main>`,
  });
}

/** Storage or configuration outage. Never serves stale data. */
export function renderUnavailablePage(locale: PageLocale = "vi"): string {
  const en = locale === "en";
  return renderDocument({
    locale,
    title: en ? "Temporarily unavailable" : "Tạm thời gián đoạn",
    body: html`<main>
<p class="mono">503</p>
<h1>${en ? "Service temporarily unavailable" : "Dịch vụ tạm thời gián đoạn"}</h1>
<p>${en ? "Please try again in a few minutes." : "Vui lòng thử lại sau ít phút."}</p>
</main>`,
  });
}
