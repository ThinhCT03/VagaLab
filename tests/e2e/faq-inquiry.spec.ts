import { expect, test, type Page } from "@playwright/test";
import { collectConsoleErrors } from "./helpers";

// Runs against the shipped configuration: sales disabled and no verified channel (state A).
// tests/e2e/inquiry-channels.spec.ts covers state B through `npm run test:e2e:channels`.

const faq = (page: Page) => page.locator("#faq");
const contact = (page: Page) => page.locator("#lien-he");
const composer = (page: Page) => page.locator("[data-inquiry-composer]");
const message = (page: Page) => page.locator("[data-inquiry-message]");
const quantity = (page: Page) => composer(page).getByLabel("Số lượng thẻ");
const copyButton = (page: Page) => composer(page).getByRole("button", { name: /Sao chép lời nhắn|Đã sao chép/ });

/** Every request made after load, so tests can prove nothing is sent anywhere. */
function trackRequests(page: Page): string[] {
  const urls: string[] = [];
  page.on("request", (request) => urls.push(request.url()));
  return urls;
}

test.describe("FAQ accordion", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/#faq");
  });

  test("lists ten questions in three groups, all collapsed", async ({ page }) => {
    await expect(faq(page).getByRole("heading", { level: 2, name: "Bạn hỏi, VagaLab trả lời." })).toBeVisible();
    await expect(faq(page).locator("[data-faq-group]")).toHaveCount(3);
    await expect(faq(page).locator("details")).toHaveCount(10);
    await expect(faq(page).locator("details[open]")).toHaveCount(0);
  });

  test("opens and closes by click", async ({ page }) => {
    const errors = collectConsoleErrors(page);
    const item = faq(page).locator("[data-faq-item='quen-pin']");
    const summary = item.locator("summary");
    await summary.click();
    await expect(item).toHaveAttribute("open", "");
    await expect(item.getByText(/không khôi phục được PIN/)).toBeVisible();
    await summary.click();
    await expect(item).not.toHaveAttribute("open", "");
    await expect(item.getByText(/không khôi phục được PIN/)).toBeHidden();
    expect(errors).toEqual([]);
  });

  test("works from the keyboard with Enter and Space and shows focus", async ({ page }) => {
    const item = faq(page).locator("[data-faq-item='pin']");
    const summary = item.locator("summary");
    await summary.focus();
    const outline = await summary.evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(outline).not.toBe("none");
    await page.keyboard.press("Enter");
    await expect(item).toHaveAttribute("open", "");
    await page.keyboard.press("Space");
    await expect(item).not.toHaveAttribute("open", "");

    // Tab moves from one question to the next; closed answers hold no focusable content.
    await page.keyboard.press("Tab");
    await expect(faq(page).locator("[data-faq-item='khong-nfc'] summary")).toBeFocused();
  });

  test("keeps every question readable without overflow when all are open", async ({ page }) => {
    await faq(page).locator("details").evaluateAll((items) => items.forEach((d) => d.setAttribute("open", "")));
    await expect(faq(page).locator("details[open]")).toHaveCount(10);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe("inquiry with sales closed and no verified channel", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/#lien-he");
  });

  test("shows an honest status and nothing to sign up for", async ({ page }) => {
    await expect(contact(page).getByRole("heading", { level: 2, name: "Sẵn sàng cho lần chạm đầu tiên?" })).toBeVisible();
    await expect(contact(page).locator("[data-inquiry-state]")).toHaveAttribute("data-inquiry-state", "closed");
    await expect(contact(page).getByTestId("inquiry-status")).toHaveText(/Chưa mở bán/);
    // No channel button, no external link, no form submission, no email or phone field.
    await expect(contact(page).locator("[data-inquiry-channel], a[href^='http']")).toHaveCount(0);
    await expect(page.locator("form")).toHaveCount(0);
    await expect(page.locator("input[type='email'], input[type='tel'], input[autocomplete='email']")).toHaveCount(0);
    await expect(contact(page).getByRole("textbox")).toHaveCount(2); // quantity and the read-only message
    await expect(message(page)).toHaveAttribute("readonly", "");
    // No fake confirmation anywhere on the page.
    await expect(page.getByText(/đăng ký thành công|đã đăng ký|đặt hàng thành công|đặt trước thành công/i)).toHaveCount(0);
    await expect(page.getByRole("button", { name: /mua|thanh toán|đặt hàng|đăng ký/i })).toHaveCount(0);
  });

  test("builds the message from fixed choices", async ({ page }) => {
    await expect(message(page)).toHaveValue(
      "Chào VagaLab, mình quan tâm đến Signature NFC Card (VL-SC1).\nSố lượng: 1 thẻ.\nMình muốn nhận thêm thông tin khi sản phẩm mở bán.",
    );
    await composer(page).getByRole("button", { name: "Tăng số lượng" }).click();
    await composer(page).getByLabel(/Quan tâm bộ mica/).check();
    await expect(message(page)).toHaveValue(/Số lượng: 2 thẻ\.\nBộ mica bảo vệ: có quan tâm\./);
  });

  test("validates quantity and keeps the stepper within limits", async ({ page }) => {
    const minus = composer(page).getByRole("button", { name: "Giảm số lượng" });
    const plus = composer(page).getByRole("button", { name: "Tăng số lượng" });
    await expect(minus).toBeDisabled();

    for (const [raw, error] of [
      ["", /Nhập số lượng/],
      ["0", /tối thiểu là 1/],
      ["1.5", /số nguyên/],
      ["abc", /số nguyên/],
    ] as const) {
      await quantity(page).fill(raw);
      await expect(quantity(page)).toHaveAttribute("aria-invalid", "true");
      await expect(composer(page).locator("[data-quantity-error]")).toHaveText(error);
      await expect(copyButton(page)).toBeDisabled();
      await expect(message(page)).not.toHaveValue(/Chào VagaLab/);
    }

    await quantity(page).fill("21");
    await expect(composer(page).locator("[data-quantity-error]")).toContainText("Doanh nghiệp");
    await expect(composer(page).getByRole("link", { name: "Xem trang Doanh nghiệp" })).toHaveAttribute("href", "/b2b");

    await quantity(page).fill("20");
    await expect(quantity(page)).toHaveAttribute("aria-invalid", "false");
    await expect(plus).toBeDisabled();
    await minus.click();
    await expect(quantity(page)).toHaveValue("19");
    await expect(copyButton(page)).toBeEnabled();
  });

  test("copies with the Clipboard API and confirms", async ({ page, context, browserName }) => {
    test.skip(browserName !== "chromium", "clipboard permissions are Chromium-only in Playwright");
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await copyButton(page).click();
    await expect(composer(page).getByRole("status")).toHaveText("Đã sao chép vào bộ nhớ tạm.");
    await expect(copyButton(page)).toHaveText("Đã sao chép");
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    // The Windows clipboard stores CRLF line endings; the text itself must match exactly.
    expect(copied.replace(/\r\n/g, "\n")).toBe(await message(page).inputValue());
  });

  test("falls back to selected text when the clipboard is refused", async ({ page }) => {
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText: () => Promise.reject(new DOMException("denied", "NotAllowedError")) },
      });
    });
    await copyButton(page).click();
    await expect(composer(page).getByRole("status")).toContainText("Ctrl+C");
    await expect(message(page)).toBeFocused();
    const selection = await message(page).evaluate((el: HTMLTextAreaElement) => [el.selectionStart, el.selectionEnd, el.value.length]);
    expect(selection).toEqual([0, selection[2], selection[2]]);
    await expect(composer(page).getByText("Đã sao chép")).toHaveCount(0);
  });

  test("falls back when the Clipboard API does not exist", async ({ page }) => {
    await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }));
    await copyButton(page).click();
    await expect(composer(page).getByRole("status")).toContainText("Ctrl+C");
    await expect(message(page)).toBeFocused();
  });

  test("adds only an allowlisted campaign code from the URL", async ({ page }) => {
    await page.goto("/?ma=tiktok01#lien-he");
    await expect(message(page)).toHaveValue(/\nMã: TIKTOK01$/);
    // Values shaped like a PIN or a Card ID, and any unknown tag, never reach the message.
    for (const raw of ["123456", "8X92AZ", "TT01", "%3Cscript%3E"]) {
      await page.goto(`/?ma=${raw}#lien-he`);
      await expect(message(page)).toHaveValue(/Mình muốn nhận thêm thông tin khi sản phẩm mở bán\.$/);
      await expect(message(page)).not.toHaveValue(/Mã:|123456|8X92AZ/);
    }
  });

  test("sends nothing, stores nothing and opens nothing", async ({ page, context }) => {
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
    const requests = trackRequests(page);
    const popups: string[] = [];
    context.on("page", (p) => popups.push(p.url()));
    const startUrl = page.url();

    await quantity(page).fill("3");
    await composer(page).getByLabel(/Quan tâm bộ mica/).check();
    await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }));
    await copyButton(page).click();
    await page.waitForTimeout(300);

    expect(requests.filter((url) => /zalo\.me|m\.me|messenger|facebook/i.test(url))).toEqual([]);
    expect(requests.filter((url) => !url.startsWith(new URL(startUrl).origin))).toEqual([]);
    expect(popups).toEqual([]);
    expect(page.url()).toBe(startUrl);
    const stored = await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length, cookie: document.cookie }));
    expect(stored).toEqual({ local: 0, session: 0, cookie: "" });
  });

  test("pricing points to the inquiry section instead of a signup", async ({ page }) => {
    await page.goto("/#pricing");
    const link = page.getByTestId("pricing-inquiry-link");
    await expect(link).toHaveText("Hỏi về ngày mở bán");
    await expect(link).toHaveAttribute("href", "#lien-he");
    await link.click();
    await expect(page).toHaveURL(/#lien-he$/);
    await expect(page.getByRole("heading", { level: 2, name: "Sẵn sàng cho lần chạm đầu tiên?" })).toBeInViewport();
    await expect(page.getByText(/Nhận tin khi/)).toHaveCount(0);
  });
});

test.describe("section anchors", () => {
  const ANCHORS = [
    ["hardware", "Bo mạch thật, cỡ thẻ ngân hàng."],
    ["playground", null],
    ["pricing", "Một phần cứng, nhiều cấp dịch vụ."],
    ["faq", "Bạn hỏi, VagaLab trả lời."],
    ["lien-he", "Sẵn sàng cho lần chạm đầu tiên?"],
  ] as const;

  for (const [id, title] of ANCHORS) {
    test(`#${id} lands with its heading below the navbar`, async ({ page }) => {
      await page.goto(`/#${id}`);
      await page.evaluate(() => document.fonts.ready);
      const heading = title
        ? page.getByRole("heading", { level: 2, name: title })
        : page.locator(`#${id}`).getByRole("heading", { level: 2 });
      await expect(heading).toBeInViewport();
      const navBottom = await page.getByRole("banner").evaluate((el) => el.getBoundingClientRect().bottom);
      const headingTop = await heading.evaluate((el) => el.getBoundingClientRect().top);
      expect(headingTop).toBeGreaterThanOrEqual(navBottom);
    });
  }

  test("footer links reach the FAQ and contact sections", async ({ page }) => {
    await page.goto("/");
    const footer = page.getByRole("contentinfo");
    await footer.getByRole("link", { name: "Hỏi đáp", exact: true }).click();
    await expect(page).toHaveURL(/#faq$/);
    await expect(page.getByRole("heading", { level: 2, name: "Bạn hỏi, VagaLab trả lời." })).toBeInViewport();
    await footer.getByRole("link", { name: "Liên hệ", exact: true }).click();
    await expect(page).toHaveURL(/#lien-he$/);
  });
});

test.describe("mobile sticky bar", () => {
  test("never covers the copy button or the last FAQ answer", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/#lien-he");
    const bar = page.locator("[data-sticky-bar]");
    await expect(bar).toBeVisible();
    await expect(bar).not.toContainText(/Nhận tin/);

    for (const target of [copyButton(page), page.locator("footer").getByText(/© \d{4} VagaLab/)]) {
      await target.scrollIntoViewIfNeeded();
      const barTop = await bar.evaluate((el) => el.getBoundingClientRect().top);
      const bottom = await target.evaluate((el) => el.getBoundingClientRect().bottom);
      expect(bottom, "content hidden under the sticky bar").toBeLessThanOrEqual(barTop + 1);
    }

    // At the very end of the page the last content still clears the bar.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const barTop = await bar.evaluate((el) => el.getBoundingClientRect().top);
    const footerBottom = await page.locator("footer").evaluate((el) => el.getBoundingClientRect().bottom);
    expect(footerBottom).toBeLessThanOrEqual(barTop + 1);
  });
});
