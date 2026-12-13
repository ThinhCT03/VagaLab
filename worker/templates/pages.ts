import { html } from "../html/escape";
import { renderDocument } from "./document";

/** Generic branded 404. Reveals nothing about whether a card exists, is suspended or is malformed. */
export function renderNotFoundPage(): string {
  return renderDocument({
    title: "Không tìm thấy",
    body: html`<main>
<p class="mono">404</p>
<h1>Không tìm thấy trang</h1>
<p>Đường dẫn không tồn tại hoặc hiện không khả dụng.</p>
<a href="/">Về trang chủ VagaLab</a>
</main>`,
  });
}

/** Storage or configuration outage. Never serves stale data. */
export function renderUnavailablePage(): string {
  return renderDocument({
    title: "Tạm thời gián đoạn",
    body: html`<main>
<p class="mono">503</p>
<h1>Dịch vụ tạm thời gián đoạn</h1>
<p>Vui lòng thử lại sau ít phút.</p>
</main>`,
  });
}
