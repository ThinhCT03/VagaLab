import { type Page, expect, test } from "@playwright/test";
import { expectNoHorizontalOverflow } from "../e2e/helpers";
import { type Card, TEXT, cardsFor, randomSource, useOwnSource } from "./fixture";

/**
 * Slice 6 in the browser against the integrated preview: Bio page, vCard download, switching
 * modes, Lost mode and restoration, as the owner and as a visitor. Reserved example domains only,
 * and every non-local request is blocked.
 */
test.beforeEach(async ({ page, context }) => {
  await useOwnSource(page);
  await context.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort("blockedbyclient"));
});

async function signIn(page: Page, card: Card) {
  await page.goto("/manage");
  await page.getByLabel("ID thẻ", { exact: true }).fill(card.cardId);
  await page.getByLabel("PIN", { exact: true }).fill(card.pin);
  await page.getByRole("button", { name: TEXT.submit }).click();
  await expect(page.getByTestId("signed-in-card-id")).toHaveText(card.cardId);
}

const save = (page: Page) => page.getByRole("button", { name: TEXT.save }).click();
const consent = (page: Page) => page.getByRole("checkbox", { name: /Tôi đồng ý công khai (địa chỉ|hồ sơ) này/ });

test("a Bio is set up, opened by a visitor, saved as a contact and replaced by a redirect", async ({ page, browser, request }, testInfo) => {
  const card = cardsFor(testInfo).bio;
  await signIn(page, card);
  await page.getByRole("radio", { name: /Trang Bio/ }).check();

  // Errors appear on save, and focus goes to the first one.
  await save(page);
  await expect(page.getByLabel("Tên hiển thị", { exact: true })).toBeFocused();
  await expect(page.getByText("Không được để trống.")).toBeVisible();
  await page.getByLabel("Tên hiển thị", { exact: true }).fill("Trần Minh An");
  await page.getByLabel("Chức danh (không bắt buộc)", { exact: true }).fill("Kỹ sư phần cứng");
  await page.getByLabel("Giới thiệu ngắn (không bắt buộc)", { exact: true }).fill("Dòng một\nDòng hai");
  for (let i = 1; i <= 5; i++) await page.getByRole("button", { name: "Thêm liên kết" }).click();
  await expect(page.getByRole("button", { name: "Đã đủ 5 liên kết" })).toBeVisible();
  await page.getByLabel("Tên liên kết 1", { exact: true }).fill("Portfolio");
  await page.getByLabel("Địa chỉ liên kết 1", { exact: true }).fill("http://example.com/work");
  await page.getByRole("button", { name: "Bỏ liên kết 5" }).click();
  await expect(page.getByRole("button", { name: "Thêm liên kết" })).toBeFocused();
  await consent(page).check();
  await save(page);
  await expect(page.getByText("Chỉ nhận địa chỉ bảo mật bắt đầu bằng https://")).toBeVisible();
  await expect(page.getByLabel("Địa chỉ liên kết 1", { exact: true })).toBeFocused();
  await page.getByLabel("Địa chỉ liên kết 1", { exact: true }).fill("https://EXAMPLE.com/work");
  await expect(page.getByTestId("bio-preview")).toContainText("example.com");
  await expect(page.getByTestId("bio-preview")).toContainText("Dòng một Dòng hai");
  await expectNoHorizontalOverflow(page);
  await page.screenshot({ path: testInfo.outputPath("portal-bio.png"), fullPage: true });
  await save(page);
  await expect(page.getByTestId("save-ok")).toHaveText(TEXT.saved);
  await expect(page.getByTestId("card-status")).toHaveText("Đang hoạt động");

  // A visitor without a session.
  const visitor = await browser.newContext({ extraHTTPHeaders: { "CF-Connecting-IP": randomSource() }, viewport: page.viewportSize() });
  await visitor.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort("blockedbyclient"));
  const visitorPage = await visitor.newPage();
  const problems: string[] = [];
  visitorPage.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") problems.push(message.text());
  });
  await visitorPage.goto(`/t/${card.cardId}`);
  await expect(visitorPage.getByRole("heading", { name: "Trần Minh An" })).toBeVisible();
  await expect(visitorPage.getByRole("link", { name: /Portfolio/ })).toHaveAttribute("href", "https://example.com/work");
  await expectNoHorizontalOverflow(visitorPage);
  // The initials overlap the banner and share the name's left edge.
  const edges = async (selector: string) => {
    const box = await visitorPage.locator(selector).boundingBox();
    if (box === null) throw new Error(`${selector} is not visible`);
    return { left: box.x, top: box.y, bottom: box.y + box.height };
  };
  const [banner, avatar, name] = [await edges(".banner"), await edges(".avatar"), await edges("h1")];
  expect(Math.abs(avatar.left - name.left)).toBeLessThan(1);
  expect(avatar.top).toBeLessThan(banner.bottom);
  expect(name.top).toBeGreaterThanOrEqual(avatar.bottom);

  // English labels on request, owner text untouched; light follows the device setting.
  await visitorPage.getByRole("link", { name: "English" }).click();
  await expect(visitorPage.locator("html")).toHaveAttribute("lang", "en");
  await expect(visitorPage.getByRole("link", { name: "Save contact" })).toBeVisible();
  await expect(visitorPage.getByRole("heading", { name: "Trần Minh An" })).toBeVisible();
  await visitorPage.emulateMedia({ colorScheme: "light" });
  await expect(visitorPage.locator("body")).toHaveCSS("background-color", "rgb(250, 249, 246)");
  await visitorPage.screenshot({ path: testInfo.outputPath("bio-light-en.png"), fullPage: true });
  await visitorPage.emulateMedia({ colorScheme: "dark" });
  await expect(visitorPage.locator("body")).toHaveCSS("background-color", "rgb(11, 12, 14)");
  await visitorPage.getByRole("link", { name: "Tiếng Việt" }).click();
  const button = visitorPage.getByRole("link", { name: "Lưu danh bạ" });
  expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await visitorPage.screenshot({ path: testInfo.outputPath("bio.png"), fullPage: true });
  const vcard = await button.getAttribute("href");
  const [download] = await Promise.all([visitorPage.waitForEvent("download"), button.click()]);
  expect(download.suggestedFilename()).toBe(`vagalab-${card.cardId}.vcf`);
  // The page works under its own CSP (a favicon request may be refused by it, nothing else).
  expect(problems.filter((text) => !text.includes("favicon"))).toEqual([]);
  expect(await visitor.cookies()).toEqual([]);

  // Switching mode asks to confirm the loss of the Bio; the old vCard link dies with it.
  await page.getByRole("radio", { name: /Chuyển hướng/ }).check();
  await page.getByLabel("Địa chỉ đích", { exact: true }).fill("https://example.com/a");
  await expect(consent(page)).not.toBeChecked();
  await consent(page).check();
  await save(page);
  await expect(page.getByText("Hãy xác nhận thay thế nội dung hiện tại trước khi lưu.")).toBeVisible();
  await page.getByRole("checkbox", { name: /trang Bio hiện tại sẽ bị thay thế/ }).check();
  await save(page);
  await expect(page.getByTestId("save-ok")).toHaveText(TEXT.saved);
  await expect(page.getByTestId("replace-warning")).toHaveCount(0);
  expect((await request.get(vcard as string)).status()).toBe(404);
  const opened = await request.get(`/t/${card.cardId}`, { maxRedirects: 0 });
  expect(opened.headers()["location"]).toBe("https://example.com/a");
  await visitor.close();
});

test("Lost mode hides the content, shows the call button, and restores everything when turned off", async ({ page, context, request }, testInfo) => {
  const card = cardsFor(testInfo).lost;
  await signIn(page, card);
  await expect(page.getByTestId("lost-section")).toHaveCount(0);
  await page.getByLabel("Địa chỉ đích", { exact: true }).fill("https://example.com/secret");
  await consent(page).check();
  await save(page);
  await expect(page.getByTestId("save-ok")).toBeVisible();

  const section = page.getByTestId("lost-section");
  await section.getByRole("button", { name: "Bật báo mất…" }).click();
  const phone = section.getByLabel("Số điện thoại để liên hệ", { exact: true });
  await expect(phone).toBeFocused();
  await phone.fill("113");
  await section.getByRole("button", { name: "Bật báo mất", exact: true }).click();
  await expect(phone).toBeFocused();
  await expect(phone).toHaveAttribute("aria-invalid", "true");
  await phone.fill("0912 345 678");
  await expect(section.getByTestId("lost-preview")).toContainText("+84 912 345 678");
  await section.getByLabel("Lời nhắn (không bắt buộc)", { exact: true }).fill("Nhờ bạn gọi giúp mình.");
  await section.getByRole("button", { name: "Bật báo mất", exact: true }).click();
  await expect(section.getByText("Hãy đánh dấu đồng ý công khai số điện thoại trước khi bật.")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("portal-lost-form.png"), fullPage: true });
  await section.getByRole("checkbox").check();

  // Offline: nothing is claimed and the form keeps its content.
  await context.setOffline(true);
  await section.getByRole("button", { name: "Bật báo mất", exact: true }).click();
  await expect(section.getByTestId("lost-error")).toContainText("Chưa lưu được");
  await expect(phone).toHaveValue("0912 345 678");
  await expect(page.getByTestId("card-status")).toHaveText("Đang hoạt động");
  await context.setOffline(false);
  await section.getByRole("button", { name: "Bật báo mất", exact: true }).click();
  await expect(section.getByTestId("lost-ok")).toContainText("Đã bật báo mất");
  await expect(page.getByTestId("card-status")).toHaveText("Đang báo mất");
  await expect(section.getByRole("heading", { name: "Thẻ đang được báo mất" })).toBeFocused();
  await expect(page.getByTestId("destination-editor")).toHaveCount(0);
  await expect(section.getByTestId("lost-phone")).toHaveText("+84 912 345 678");
  await expectNoHorizontalOverflow(page);
  await page.screenshot({ path: testInfo.outputPath("portal-lost-on.png"), fullPage: true });

  // The finder's page, in its own tab.
  const finder = await context.newPage();
  await finder.goto(`/t/${card.cardId}`);
  await expect(finder.getByRole("heading", { name: "Cảm ơn bạn đã nhặt được thẻ này." })).toBeVisible();
  await expect(finder.getByRole("link", { name: "Gọi cho chủ thẻ" })).toHaveAttribute("href", "tel:+84912345678");
  await expect(finder.getByText("Nhờ bạn gọi giúp mình.")).toBeVisible();
  expect(await finder.content()).not.toContain("example.com");
  await expectNoHorizontalOverflow(finder);
  await finder.screenshot({ path: testInfo.outputPath("lost.png"), fullPage: true });
  await finder.close();

  // Replace the details without a note, then turn it off.
  await section.getByRole("button", { name: "Sửa thông tin liên hệ…" }).click();
  await expect(phone).toHaveValue("+84 912 345 678");
  await phone.fill("0987654321");
  await section.getByLabel("Lời nhắn (không bắt buộc)", { exact: true }).fill("");
  await section.getByRole("checkbox").check();
  await section.getByRole("button", { name: "Cập nhật thông tin" }).click();
  await expect(section.getByTestId("lost-phone")).toHaveText("+84 987 654 321");
  await expect(section.getByTestId("lost-note")).toHaveText("Không có");
  await section.getByRole("button", { name: "Tắt báo mất" }).click();
  await expect(section.getByTestId("lost-ok")).toContainText("Đã tắt báo mất");
  await expect(page.getByTestId("card-status")).toHaveText("Đang hoạt động");
  await expect(page.getByLabel("Địa chỉ đích", { exact: true })).toHaveValue("https://example.com/secret");
  const opened = await request.get(`/t/${card.cardId}`, { maxRedirects: 0 });
  expect(opened.headers()["location"]).toBe("https://example.com/secret");
  // The old number is gone from the form too.
  await section.getByRole("button", { name: "Bật báo mất…" }).click();
  await expect(phone).toHaveValue("");
  await section.getByRole("button", { name: "Hủy" }).click();
  await expect(section.getByRole("button", { name: "Bật báo mất…" })).toBeFocused();

  const stored = await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length, cookie: document.cookie }));
  expect(stored).toEqual({ local: 0, session: 0, cookie: "" });
});
