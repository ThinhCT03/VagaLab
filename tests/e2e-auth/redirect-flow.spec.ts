import { type APIRequestContext, type Page, expect, test } from "@playwright/test";
import { expectNoHorizontalOverflow } from "../e2e/helpers";
import { type Card, TEXT, cardsFor, randomSource, useOwnSource } from "./fixture";

/**
 * Slice 5 in the browser against the integrated preview with a synthetic card issued by the
 * operator tooling: setup → login → consent → save → redirect → edit → conflict → wipe → setup.
 * Destinations are reserved example domains. The browser never follows a card redirect off the
 * machine: redirects are read with maxRedirects 0, and every non-local request is blocked.
 */

const A = "https://example.com/a";
const B = "https://example.org/b";
const C = "https://example.net/c";

test.beforeEach(async ({ page, context }) => {
  await useOwnSource(page);
  // Belt and braces: nothing may leave the machine.
  await context.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort("blockedbyclient"));
});

async function signIn(page: Page, card: Card) {
  await page.getByLabel("ID thẻ", { exact: true }).fill(card.cardId);
  await page.getByLabel("PIN", { exact: true }).fill(card.pin);
  await page.getByRole("button", { name: TEXT.submit }).click();
  await expect(page.getByTestId("signed-in-card-id")).toHaveText(card.cardId);
}

/** Where /t/{id} sends a visitor, without following it. */
async function cardLocation(request: APIRequestContext, cardId: string): Promise<string | null> {
  const response = await request.get(`/t/${cardId}`, { maxRedirects: 0, headers: { "CF-Connecting-IP": randomSource() } });
  expect(response.status()).toBe(302);
  expect(response.headers()["cache-control"]).toBe("private, no-store");
  return response.headers()["location"] ?? null;
}

async function saveDestination(page: Page, url: string) {
  await page.getByLabel("Địa chỉ đích", { exact: true }).fill(url);
  const consent = page.getByRole("checkbox", { name: /Tôi đồng ý công khai địa chỉ này/ });
  if (!(await consent.isChecked())) await consent.check();
  await page.getByRole("button", { name: TEXT.save }).click();
}

test("a synthetic card goes from setup to a working redirect, is edited, conflicts and is wiped", async ({ page, browser, request }, testInfo) => {
  const card = cardsFor(testInfo).redirect;
  const setupPath = `/manage?cardId=${card.cardId}&setup=1`;

  // 3. The unclaimed card's URL leads to setup, with the ID pre-filled and no PIN in the URL.
  expect(await cardLocation(request, card.cardId)).toBe(setupPath);
  await page.goto(`/t/${card.cardId}`);
  await expect(page).toHaveURL(new RegExp(`/manage\\?cardId=${card.cardId}&setup=1$`));
  await expect(page.getByTestId("setup-intro")).toBeVisible();
  await expect(page.getByLabel("ID thẻ", { exact: true })).toHaveValue(card.cardId);

  // 4–5. Login alone does not activate.
  await signIn(page, card);
  await expect(page.getByTestId("card-status")).toHaveText("Chưa kích hoạt");
  await expect(page.getByRole("heading", { name: "Thiết lập lần đầu: chuyển hướng trực tiếp" })).toBeVisible();
  await expect(page.getByTestId("public-url")).toHaveText(new RegExp(`/t/${card.cardId}$`));
  await expect(page.getByTestId("planned-features")).toContainText("chưa dùng được");
  expect(await cardLocation(request, card.cardId)).toBe(setupPath);

  // 6. Preview shows the canonical URL; consent is required; the save activates.
  await page.getByLabel("Địa chỉ đích", { exact: true }).fill("https://EXAMPLE.com/a");
  await expect(page.getByTestId("preview-host")).toHaveText("example.com");
  await expect(page.getByTestId("preview-url")).toHaveText(A);
  await page.getByRole("button", { name: TEXT.save }).click();
  await expect(page.getByText("Hãy đánh dấu đồng ý công khai trước khi lưu.")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /Tôi đồng ý công khai/ })).toBeFocused();
  expect(await cardLocation(request, card.cardId)).toBe(setupPath);
  await saveDestination(page, "https://EXAMPLE.com/a");
  await expect(page.getByTestId("save-ok")).toHaveText(TEXT.saved);
  await expect(page.getByTestId("card-status")).toHaveText("Đang hoạt động");
  await expect(page.getByRole("heading", { name: "Đường dẫn chuyển hướng" })).toBeVisible();
  await expect(page.getByTestId("try-card-link")).toHaveAttribute("href", `/t/${card.cardId}`);

  // 7. The permanent URL redirects to A, and the open is counted.
  expect(await cardLocation(request, card.cardId)).toBe(A);
  await page.reload();
  await expect(page.getByTestId("tap-count")).toHaveText("1");
  await expect(page.getByLabel("Địa chỉ đích", { exact: true })).toHaveValue(A);

  // 8–9. Edit to B: the same URL now leads to B.
  await saveDestination(page, B);
  await expect(page.getByTestId("save-ok")).toHaveText(TEXT.saved);
  expect(await cardLocation(request, card.cardId)).toBe(B);

  // 10. A second session saves C; this page still holds the older revision and gets a conflict.
  const other = await browser.newContext({ extraHTTPHeaders: { "CF-Connecting-IP": randomSource() } });
  await other.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort("blockedbyclient"));
  const otherPage = await other.newPage();
  await otherPage.goto("/manage");
  await signIn(otherPage, card);
  await saveDestination(otherPage, C);
  await expect(otherPage.getByTestId("save-ok")).toHaveText(TEXT.saved);
  await saveDestination(page, "https://example.com/d");
  await expect(page.getByTestId("save-conflict")).toBeVisible();
  expect(await cardLocation(request, card.cardId)).toBe(C);
  await page.getByRole("button", { name: "Tải lại thông tin thẻ" }).click();
  await expect(page.getByLabel("Địa chỉ đích", { exact: true })).toHaveValue(C);
  await expect(page.getByTestId("save-conflict")).toHaveCount(0);

  // 11. Wipe with the current PIN and the confirmation.
  await page.getByRole("button", { name: "Bắt đầu xóa dữ liệu…" }).click();
  await expect(page.getByRole("heading", { name: `Xác nhận xóa dữ liệu thẻ ${card.cardId}` })).toBeFocused();
  await page.getByRole("button", { name: "Xóa dữ liệu thẻ" }).click();
  await expect(page.getByLabel("PIN hiện tại để xác nhận", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await page.getByLabel("PIN hiện tại để xác nhận", { exact: true }).fill(card.pin);
  await page.getByRole("checkbox", { name: /Tôi hiểu dữ liệu trên sẽ bị xóa/ }).check();
  await page.getByRole("button", { name: "Xóa dữ liệu thẻ" }).click();
  await expect(page.getByTestId("portal-notice")).toHaveText(TEXT.wiped);
  await expect(page.getByLabel("ID thẻ", { exact: true })).toHaveValue(card.cardId);

  // 12. The other session ended too.
  const stale = await otherPage.request.get(`/api/cards/${card.cardId}`);
  expect(stale.status()).toBe(401);
  await otherPage.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(otherPage.getByTestId("portal-notice")).toHaveText(TEXT.expired);
  await expect(otherPage.getByTestId("owner-panel")).toHaveCount(0);
  await other.close();

  // 13–14. No destination any more: the card URL is the setup flow again.
  expect(await cardLocation(request, card.cardId)).toBe(setupPath);
  await page.goto(`/t/${card.cardId}`);
  await expect(page.getByTestId("setup-intro")).toBeVisible();
  await signIn(page, card);
  await expect(page.getByTestId("card-status")).toHaveText("Chưa kích hoạt");
  await expect(page.getByTestId("tap-count")).toHaveText("0");
  await expect(page.getByLabel("Địa chỉ đích", { exact: true })).toHaveValue("");

  // 15. No PIN or token in any URL this page visited (the harness also scans every log line).
  expect(page.url()).not.toContain(card.pin);
  await expectNoHorizontalOverflow(page);
});

test("the editor explains invalid destinations and keeps the draft when a save fails", async ({ page, context }, testInfo) => {
  const card = cardsFor(testInfo).editor;
  await page.goto("/manage");
  await signIn(page, card);
  const input = page.getByLabel("Địa chỉ đích", { exact: true });

  const cases: [string, string][] = [
    ["http://example.com/", "Chỉ nhận địa chỉ bảo mật bắt đầu bằng https://"],
    ["https://vagalab.vn/t/2A2A2A", "Thẻ không thể chuyển về chính trang VagaLab."],
    ["https://localhost/", "Địa chỉ nội bộ hoặc dành cho thử nghiệm không mở được từ điện thoại người khác."],
    ["https://user:pw@example.com/", "Địa chỉ không được chứa tên đăng nhập hoặc mật khẩu."],
    ["https://192.168.1.1/", "Hãy dùng tên miền thay cho địa chỉ IP."],
    ["example.com", "Địa chỉ chưa đúng dạng. Hãy dùng địa chỉ đầy đủ, bắt đầu bằng https://"],
  ];
  for (const [value, message] of cases) {
    await input.fill(value);
    await page.getByRole("button", { name: TEXT.save }).click();
    await expect(page.getByText(message)).toBeVisible();
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(input).toBeFocused();
  }

  // Offline: nothing is claimed, the draft stays, and a retry once online saves it.
  await input.fill("https://example.com/offline");
  await page.getByRole("checkbox", { name: /Tôi đồng ý công khai/ }).check();
  await context.setOffline(true);
  await page.getByRole("button", { name: TEXT.save }).click();
  await expect(page.getByTestId("save-error")).toContainText("Chưa lưu được");
  await expect(input).toHaveValue("https://example.com/offline");
  await expect(page.getByTestId("card-status")).toHaveText("Chưa kích hoạt");
  await context.setOffline(false);
  await page.getByRole("button", { name: TEXT.save }).click();
  await expect(page.getByTestId("save-ok")).toHaveText(TEXT.saved);
  await expect(page.getByTestId("card-status")).toHaveText("Đang hoạt động");

  // A wrong PIN never wipes; the card keeps working.
  await page.getByRole("button", { name: "Bắt đầu xóa dữ liệu…" }).click();
  await page.getByLabel("PIN hiện tại để xác nhận", { exact: true }).fill(card.pin === "999999" ? "999998" : "999999");
  await page.getByRole("checkbox", { name: /Tôi hiểu dữ liệu trên sẽ bị xóa/ }).check();
  await page.getByRole("button", { name: "Xóa dữ liệu thẻ" }).click();
  await expect(page.getByText("PIN hiện tại không đúng.")).toBeVisible();
  await page.getByRole("button", { name: "Hủy" }).click();
  await expect(page.getByRole("button", { name: "Bắt đầu xóa dữ liệu…" })).toBeFocused();
  await expect(page.getByTestId("card-status")).toHaveText("Đang hoạt động");

  // Storage stays empty: drafts live in memory only.
  const stored = await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length, cookie: document.cookie }));
  expect(stored).toEqual({ local: 0, session: 0, cookie: "" });
  await expectNoHorizontalOverflow(page);
});
