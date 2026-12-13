import { expect, test, type Page } from "@playwright/test";
import { collectConsoleErrors } from "./helpers";

const FEATURES = ["profile", "redirect", "vietqr", "lost"] as const;

const section = (page: Page) => page.locator("#playground");
const tab = (page: Page, id: string) => page.getByTestId(`feature-tab-${id}`);
const activeScreen = (page: Page) => page.locator('[data-playground] [data-screen][data-active="true"]');

async function openPlayground(page: Page): Promise<void> {
  await page.goto("/");
  await section(page).scrollIntoViewIfNeeded();
  await expect(tab(page, "profile")).toHaveAttribute("aria-selected", "true");
}

/** Records every request after load so tests can prove the playground stays offline. */
function trackRequests(page: Page): { url: string; method: string }[] {
  const requests: { url: string; method: string }[] = [];
  page.on("request", (request) => requests.push({ url: request.url(), method: request.method() }));
  return requests;
}

test.describe("feature playground", () => {
  test.beforeEach(async ({ page }) => {
    await openPlayground(page);
  });

  test("switches between the four features by click, with matching panel and phone screen", async ({ page }) => {
    const errors = collectConsoleErrors(page);
    for (const id of FEATURES) {
      await tab(page, id).click();
      await expect(tab(page, id)).toHaveAttribute("aria-selected", "true");
      await expect(page.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", `playground-tab-${id}`);
      await expect(page.getByTestId(`controls-${id}`)).toBeVisible();
      // Lost starts switched off, so its phone shows the profile visitors normally see.
      await expect(activeScreen(page)).toHaveAttribute("data-screen", id === "lost" ? "lost-profile" : id);
      await expect(page.locator('[role="tab"][aria-selected="true"]')).toHaveCount(1);
    }
    expect(errors).toEqual([]);
  });

  test("the selector works from the keyboard with roving focus", async ({ page }) => {
    await tab(page, "profile").focus();
    await page.keyboard.press("ArrowRight");
    await expect(tab(page, "redirect")).toBeFocused();
    await expect(tab(page, "redirect")).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("End");
    await expect(tab(page, "lost")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(tab(page, "profile")).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(tab(page, "lost")).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Home");
    await expect(tab(page, "profile")).toHaveAttribute("aria-selected", "true");
    // Only the selected tab is in the tab order; Tab moves into the panel controls.
    await expect(page.locator('[role="tab"][tabindex="0"]')).toHaveCount(1);
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Tên hiển thị")).toBeFocused();
  });

  test("profile edits update the phone live, respect the limits and reset to the demo", async ({ page }) => {
    const name = page.getByLabel("Tên hiển thị");
    const role = page.getByLabel("Chức danh");
    const screen = activeScreen(page);

    await name.fill("Lê Thu Hà");
    await role.fill("Nhà thiết kế sản phẩm");
    await expect(screen.getByTestId("profile-name")).toHaveText("Lê Thu Hà");
    await expect(screen.getByTestId("profile-role")).toHaveText("Nhà thiết kế sản phẩm");
    await expect(screen.getByTestId("profile-initials")).toHaveText("TH");
    await expect(page.getByTestId("controls-profile")).toContainText("9/60");

    await name.fill("");
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByTestId("controls-profile")).toContainText("Tên hiển thị cần ít nhất 1 ký tự.");
    await expect(screen.getByTestId("profile-name")).toHaveText("Tên của bạn");

    await name.fill("A".repeat(75));
    await expect(name).toHaveValue("A".repeat(60));
    await expect(page.getByTestId("controls-profile")).toContainText("60/60");

    await page.getByTestId("reset-profile").click();
    await expect(name).toHaveValue("Trần Minh An");
    await expect(role).toHaveValue("Kỹ sư phần cứng nhúng");
    await expect(screen.getByTestId("profile-name")).toHaveText("Trần Minh An");

    await page.getByTestId("try-vcard").click();
    await expect(page.getByTestId("playground-notice")).toContainText("mô phỏng");
  });

  test("the redirect demo opens the chosen destination without leaving the page", async ({ page, context }) => {
    let popups = 0;
    context.on("page", () => (popups += 1));
    const requests = trackRequests(page);
    const startUrl = page.url();

    await tab(page, "redirect").click();
    await expect(activeScreen(page).getByTestId("redirect-lock")).toBeVisible();
    await page.getByTestId("controls-redirect").getByText("Website studio", { exact: true }).click();
    await expect(page.getByRole("radio", { name: /Website studio/ })).toBeChecked();
    await expect(page.getByTestId("controls-redirect")).toContainText("vagalab.vn/t/8X92AZ");

    await page.getByTestId("redirect-tap").click();
    await expect(page.getByTestId("redirect-status")).toContainText("Điện thoại đã nhận thẻ");
    await expect(activeScreen(page).getByTestId("redirect-loading")).toBeVisible({ timeout: 3000 });
    const shown = activeScreen(page).getByTestId("redirect-page");
    await expect(shown).toHaveAttribute("data-destination", "website", { timeout: 3000 });
    await expect(shown).toContainText("studio-minhan.example");
    await expect(page.getByTestId("redirect-status")).toContainText("Đã mở studio-minhan.example");

    // Choosing another destination changes what the next tap opens; the card URL stays the same.
    await page.getByTestId("controls-redirect").getByText("Portfolio", { exact: true }).click();
    await expect(activeScreen(page).getByTestId("redirect-lock")).toContainText("minhan.example");
    await page.getByTestId("redirect-tap").click();
    await expect(activeScreen(page).getByTestId("redirect-page")).toHaveAttribute("data-destination", "portfolio", {
      timeout: 4000,
    });

    expect(page.url()).toBe(startUrl);
    expect(popups).toBe(0);
    const origin = new URL(startUrl).origin;
    expect(requests.filter((r) => !r.url.startsWith(origin) || r.url.includes("/t/") || r.url.includes(".example"))).toEqual([]);
  });

  test("the VietQR copy is simulated and never touches the clipboard", async ({ page }) => {
    await page.addInitScript(() => {
      const calls: string[] = [];
      (window as unknown as { __clipboardCalls: string[] }).__clipboardCalls = calls;
      if (navigator.clipboard) {
        navigator.clipboard.writeText = async (text: string) => {
          calls.push(text);
        };
      }
    });
    await openPlayground(page);
    await tab(page, "vietqr").click();
    const screen = activeScreen(page);
    await expect(screen).toContainText("Ngân hàng Mẫu");
    await expect(screen).toContainText("0123 •••• 6789");
    await expect(screen).toContainText("PHỎNG");
    await page.getByTestId("copy-account").click();
    await expect(page.getByTestId("playground-notice")).toContainText("Đã sao chép · mô phỏng");
    expect(await page.evaluate(() => (window as unknown as { __clipboardCalls: string[] }).__clipboardCalls.length)).toBe(0);
  });

  test("Lost mode switches to the recovery screen and restores the profile", async ({ page }) => {
    await page.getByLabel("Tên hiển thị").fill("Lê Thu Hà");
    await tab(page, "lost").click();
    const lostSwitch = page.getByRole("switch", { name: "Chế độ báo mất" });
    await expect(lostSwitch).toHaveAttribute("aria-checked", "false");
    await expect(page.getByTestId("try-call")).toHaveCount(0);

    await lostSwitch.click();
    await expect(lostSwitch).toHaveAttribute("aria-checked", "true");
    await expect(page.getByTestId("controls-lost")).toContainText("Đang bật");
    const screen = activeScreen(page);
    await expect(screen).toHaveAttribute("data-screen", "lost");
    await expect(screen).toContainText("Thẻ đang được báo mất");
    await expect(screen).toContainText("+84 9•• ••• 123");
    await expect(screen).not.toContainText("Lê Thu Hà");

    await page.getByTestId("try-call").click();
    await expect(page.getByTestId("playground-notice")).toContainText("không thực hiện cuộc gọi");

    await page.getByTestId("restore-profile").click();
    await expect(lostSwitch).toHaveAttribute("aria-checked", "false");
    await expect(activeScreen(page)).toHaveAttribute("data-screen", "lost-profile");
    await expect(activeScreen(page).getByTestId("profile-name")).toHaveText("Lê Thu Hà");
  });

  test("contains no real links, dial links or forms that could submit", async ({ page }) => {
    await expect(section(page).locator("a[href]")).toHaveCount(0);
    await expect(page.locator('a[href^="tel:"], a[href^="sms:"]')).toHaveCount(0);
    await expect(section(page).locator("form")).toHaveCount(0);
  });

  test("visitor input is never persisted or sent", async ({ page }) => {
    const requests = trackRequests(page);
    await page.getByLabel("Tên hiển thị").fill("Tên thử nghiệm riêng tư");
    await page.getByLabel("Chức danh").fill("Chức danh riêng tư");
    await tab(page, "vietqr").click();
    await page.getByTestId("copy-account").click();
    await tab(page, "lost").click();
    await page.getByRole("switch", { name: "Chế độ báo mất" }).click();

    const stored = await page.evaluate(() => ({
      local: localStorage.length,
      session: sessionStorage.length,
      cookie: document.cookie,
      url: location.href,
    }));
    expect(stored).toEqual({ local: 0, session: 0, cookie: "", url: expect.not.stringContaining("riêng") });
    expect(requests.filter((r) => r.method !== "GET")).toEqual([]);
    expect(requests.filter((r) => decodeURIComponent(r.url).includes("riêng tư"))).toEqual([]);

    // Reloading brings back the demo: nothing was kept.
    await page.reload();
    await expect(page.getByLabel("Tên hiển thị")).toHaveValue("Trần Minh An");
  });

  test("the selector stays reachable while scrolling through the section on small screens", async ({ page }) => {
    test.skip((page.viewportSize()?.width ?? 1280) >= 1024, "sticky selector is a small-screen layout");
    await page.getByTestId("reset-profile").scrollIntoViewIfNeeded();
    const navBottom = await page.getByRole("banner").evaluate((el) => el.getBoundingClientRect().bottom);
    const bar = await page.getByRole("tablist").boundingBox();
    expect(bar).not.toBeNull();
    expect(bar!.y).toBeGreaterThanOrEqual(navBottom - 1);
    expect(bar!.y).toBeLessThan(navBottom + 24);

    // Selecting a feature from below the phone brings the phone back into view.
    await tab(page, "lost").click();
    await expect
      .poll(async () => (await page.getByTestId("playground-phone").boundingBox())?.y ?? -9999, { timeout: 3000 })
      .toBeGreaterThan(navBottom);
  });
});

test.describe("feature playground with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the redirect demo shows the destination immediately", async ({ page }) => {
    await openPlayground(page);
    await tab(page, "redirect").click();
    await page.getByTestId("redirect-tap").click();
    await expect(activeScreen(page).getByTestId("redirect-page")).toHaveAttribute("data-destination", "portfolio", {
      timeout: 300,
    });
    await expect(page.locator("#playground .sim-ring")).toHaveCount(0);
    const opacity = await activeScreen(page).evaluate((el) => getComputedStyle(el).opacity);
    expect(Number(opacity)).toBeGreaterThan(0.95);
  });
});
