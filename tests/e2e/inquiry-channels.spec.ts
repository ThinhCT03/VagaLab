import { expect, test } from "@playwright/test";
import { collectConsoleErrors } from "./helpers";

// State B: sales closed with a verified channel. Needs the synthetic build from
// `npm run test:e2e:channels` (scripts/e2e-channels.mjs); skipped in the normal run.
const SYNTHETIC_ZALO = "https://zalo.me/0000000000";

test.describe("inquiry with a verified channel", () => {
  test.skip(!process.env.E2E_SYNTHETIC_CHANNELS, "needs the synthetic channel build (npm run test:e2e:channels)");

  test.beforeEach(async ({ page }) => {
    await page.goto("/#lien-he");
  });

  test("renders only the valid Zalo channel, opened by the visitor in a new tab", async ({ page }) => {
    const errors = collectConsoleErrors(page);
    const contact = page.locator("#lien-he");
    await expect(contact.locator("[data-inquiry-state]")).toHaveAttribute("data-inquiry-state", "channels");
    await expect(contact.getByTestId("inquiry-status")).toHaveText(/Chưa mở bán · đang nhận câu hỏi/);

    const channels = contact.locator("[data-inquiry-channel]");
    await expect(channels).toHaveCount(1); // the plain-HTTP Messenger URL is rejected
    const zalo = channels.first();
    await expect(zalo).toHaveAttribute("data-inquiry-channel", "zalo");
    await expect(zalo).toHaveAccessibleName("Mở Zalo để gửi lời nhắn");
    await expect(zalo).toHaveAttribute("href", SYNTHETIC_ZALO);
    await expect(zalo).toHaveAttribute("target", "_blank");
    await expect(zalo).toHaveAttribute("rel", "noopener noreferrer");
    await expect(contact.getByText("Bạn tự gửi tin nhắn; VagaLab không tự đăng ký hay gửi gì thay bạn.")).toBeVisible();
    await expect(contact.getByText(/Mở Zalo và tự gửi/)).toBeVisible();
    await expect(page.locator("a[href*='m.me']")).toHaveCount(0);
    await expect(page.getByText(/Nhận tin khi|đăng ký thành công|đã đăng ký/i)).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("composing and copying never contacts the channel by itself", async ({ page, context }) => {
    const requests: string[] = [];
    page.on("request", (request) => requests.push(request.url()));
    const popups: string[] = [];
    context.on("page", (p) => popups.push(p.url()));

    const composer = page.locator("[data-inquiry-composer]");
    await composer.getByRole("button", { name: "Tăng số lượng" }).click();
    await composer.getByLabel(/Quan tâm bộ mica/).check();
    await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }));
    await composer.getByRole("button", { name: "Sao chép lời nhắn" }).click();
    await page.waitForTimeout(300);

    expect(requests.filter((url) => url.includes("zalo.me"))).toEqual([]);
    expect(popups).toEqual([]);
  });

  test("the pricing link and mobile sticky bar ask about the launch date", async ({ page }) => {
    await expect(page.getByTestId("pricing-inquiry-link")).toHaveAttribute("href", "#lien-he");
    await page.setViewportSize({ width: 360, height: 740 });
    const sticky = page.locator("[data-sticky-bar] a[href^='https://']");
    await expect(sticky).toHaveText("Hỏi ngày mở bán · Zalo");
    await expect(sticky).toHaveAttribute("href", SYNTHETIC_ZALO);
    await expect(sticky).toHaveAttribute("rel", "noopener noreferrer");
  });
});

test.describe("business inquiry with a verified channel", () => {
  test.skip(!process.env.E2E_SYNTHETIC_CHANNELS, "needs the synthetic channel build (npm run test:e2e:channels)");

  test("offers the same verified channel and never sends by itself", async ({ page, context }) => {
    const requests: string[] = [];
    page.on("request", (request) => requests.push(request.url()));
    const popups: string[] = [];
    context.on("page", (p) => popups.push(p.url()));

    await page.goto("/b2b#yeu-cau");
    const section = page.locator("#yeu-cau");
    await expect(section.locator("[data-inquiry-state]")).toHaveAttribute("data-inquiry-state", "channels");
    const channels = section.locator("[data-inquiry-channel]");
    await expect(channels).toHaveCount(1);
    await expect(channels.first()).toHaveAttribute("href", SYNTHETIC_ZALO);
    await expect(channels.first()).toHaveAttribute("rel", "noopener noreferrer");

    await page.getByTestId("brand-input").fill("Thương Hiệu Thử");
    await section.locator("[data-inquiry-composer]").getByLabel("Số lượng dự kiến").fill("120");
    await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }));
    await section.getByRole("button", { name: "Sao chép lời nhắn" }).click();
    await page.waitForTimeout(300);

    expect(requests.filter((url) => url.includes("zalo.me"))).toEqual([]);
    expect(popups).toEqual([]);
    await expect(section.locator("[data-inquiry-message]")).not.toHaveValue(/Thương Hiệu Thử/);
  });
});
