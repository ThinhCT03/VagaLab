import { expect, test, type Locator, type Page } from "@playwright/test";
import { clickPrimaryNav, expectNoHorizontalOverflow } from "./helpers";

const WIDTHS = [
  { width: 360, height: 740 },
  { width: 375, height: 812 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
] as const;

type Box = { x: number; y: number; width: number; height: number };

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

async function box(locator: Locator): Promise<Box> {
  const result = await locator.boundingBox();
  if (!result) throw new Error("element has no bounding box");
  return result;
}

async function ready(page: Page): Promise<void> {
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
}

// The viewport sweep sets sizes explicitly, so it runs once rather than per project.
test.describe("responsive storefront layout", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== "desktop-1280", "viewport sweep runs once");
  });

  for (const size of WIDTHS) {
    test(`${size.width}px: no overflow, no overlap, 44 px targets, sticky bar rules`, async ({ page }) => {
      await page.setViewportSize(size);
      await ready(page);
      await expectNoHorizontalOverflow(page);

      const heading = await box(page.getByRole("heading", { level: 1 }));
      const stage = await box(page.getByTestId("product-stage"));
      const cta = await box(page.getByTestId("tap-cta"));
      expect(overlaps(heading, stage), "headline overlaps product").toBe(false);
      expect(overlaps(cta, stage), "CTA overlaps product").toBe(false);
      expect(overlaps(heading, cta), "headline overlaps CTA").toBe(false);

      // Every visible interactive control in the chrome and hero meets the 44 px target.
      const targets = page.locator(
        "header a:visible, header button:visible, [data-sticky-bar] a:visible, [data-sticky-bar] button:visible, #main section[aria-labelledby='hero-title'] a:visible, [data-testid='tap-cta'], footer a:visible",
      );
      const count = await targets.count();
      expect(count).toBeGreaterThan(3);
      for (let i = 0; i < count; i++) {
        const target = targets.nth(i);
        const b = await box(target);
        const label = (await target.getAttribute("aria-label")) ?? (await target.innerText());
        expect(b.height, `touch target height: ${label}`).toBeGreaterThanOrEqual(44);
        expect(b.width, `touch target width: ${label}`).toBeGreaterThanOrEqual(44);
      }

      const stickyBar = page.locator("[data-sticky-bar]");
      if (size.width < 768) {
        await expect(stickyBar).toBeVisible();
        const bar = await box(stickyBar);
        expect(bar.y + bar.height).toBeCloseTo(size.height, 0);
        // The primary action is reachable above the bar in the first viewport.
        expect(cta.y + cta.height).toBeLessThanOrEqual(bar.y);
        expect(heading.y).toBeGreaterThanOrEqual(0);
      } else {
        await expect(stickyBar).toBeHidden();
      }
    });
  }

  test("layout stays stable while the page loads", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      const w = window as unknown as { __cls: number };
      w.__cls = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) {
          if (!entry.hadRecentInput) w.__cls += entry.value;
        }
      }).observe({ type: "layout-shift", buffered: true });
    });
    await ready(page);
    await page.waitForTimeout(1000);
    const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
    expect(cls).toBeLessThan(0.05);
  });
});

test.describe("mobile menu and keyboard access", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await ready(page);
  });

  test("opens as a modal, closes with Escape and returns focus", async ({ page }) => {
    const trigger = page.getByRole("button", { name: "Mở menu" });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Menu chính" });
    await expect(dialog).toBeVisible();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe("");
  });

  test("section links close the menu and reach their anchors", async ({ page }) => {
    await clickPrimaryNav(page, "Bảng giá");
    await expect(page.getByRole("dialog", { name: "Menu chính" })).toBeHidden();
    await expect(page).toHaveURL(/#pricing$/);
    await expect(page.getByRole("heading", { level: 2, name: "Chưa mở bán." })).toBeInViewport();
  });

  test("skip link is first in tab order and focus is visible", async ({ page }) => {
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Bỏ qua tới nội dung chính" });
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press("Tab");
    const outline = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      return el ? getComputedStyle(el).outlineStyle : "none";
    });
    expect(outline).not.toBe("none");
  });
});

test.describe("desktop navigation", () => {
  test("section anchors and page links work from the navbar", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await ready(page);
    await clickPrimaryNav(page, "Phần cứng");
    await expect(page).toHaveURL(/#hardware$/);
    await expect(page.getByRole("heading", { level: 2, name: "Phần cứng đang ở giai đoạn mẫu thử." })).toBeInViewport();
    await clickPrimaryNav(page, "Doanh nghiệp");
    await expect(page).toHaveURL(/\/b2b$/);
    await expect(page.getByRole("banner").getByRole("link", { name: "Doanh nghiệp" })).toHaveAttribute("aria-current", "page");
  });

  test("the portal uses its own header without storefront navigation", async ({ page }) => {
    await page.goto("/manage");
    await expect(page.getByRole("link", { name: "Về trang chủ", exact: true })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Điều hướng chính" })).toHaveCount(0);
    await expect(page.locator("[data-sticky-bar]")).toHaveCount(0);
  });
});
