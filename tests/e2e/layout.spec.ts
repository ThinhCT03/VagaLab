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
      // The card itself: the stage adds transparent room for callouts, which mobile pulls in with negative margins.
      const card = await box(page.getByTestId("product-trigger"));
      const cta = await box(page.getByTestId("tap-cta"));
      expect(overlaps(heading, card), "headline overlaps product").toBe(false);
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

      // Feature playground: phone and controls sit side by side or stacked, never on top of each other,
      // and every feature tab is a full touch target.
      const phone = await box(page.getByTestId("playground-phone"));
      const panel = await box(page.getByRole("tabpanel"));
      expect(overlaps(phone, panel), "playground phone overlaps its controls").toBe(false);
      expect(phone.x, "phone starts on screen").toBeGreaterThanOrEqual(0);
      expect(phone.x + phone.width, "phone ends on screen").toBeLessThanOrEqual(size.width);
      const tabs = page.getByRole("tab");
      await expect(tabs).toHaveCount(4);
      for (const t of await tabs.all()) {
        const b = await box(t);
        expect(b.height, "feature tab height").toBeGreaterThanOrEqual(44);
        expect(b.width, "feature tab width").toBeGreaterThanOrEqual(44);
        expect(b.x + b.width, "feature tab on screen").toBeLessThanOrEqual(size.width);
      }

      // Product callouts, where shown, stay on screen and never collide with each other.
      const callouts = page.locator("[data-callout]:visible");
      const labels = await Promise.all((await callouts.all()).map((c) => box(c)));
      for (const [i, a] of labels.entries()) {
        expect(a.x, `callout ${i + 1} starts on screen`).toBeGreaterThanOrEqual(0);
        expect(a.x + a.width, `callout ${i + 1} ends on screen`).toBeLessThanOrEqual(size.width);
        for (const b of labels.slice(i + 1)) expect(overlaps(a, b), `callout ${i + 1} overlaps another`).toBe(false);
      }

      // FAQ and inquiry: full touch targets, and the composer never sits on top of the inquiry steps.
      const faqAndInquiry = page.locator(
        "#faq summary, #lien-he button, #lien-he a:visible, #lien-he input[type='text'], [data-inquiry-composer] label:has(input[type='checkbox'])",
      );
      expect(await faqAndInquiry.count()).toBeGreaterThanOrEqual(15);
      for (const target of await faqAndInquiry.all()) {
        const b = await box(target);
        const label = (await target.getAttribute("aria-label")) ?? (await target.innerText()).slice(0, 40);
        expect(b.height, `touch target height: ${label}`).toBeGreaterThanOrEqual(44);
        expect(b.width, `touch target width: ${label}`).toBeGreaterThanOrEqual(44);
        expect(b.x + b.width, `on screen: ${label}`).toBeLessThanOrEqual(size.width);
      }
      const steps = await box(page.locator("#lien-he ol"));
      const composer = await box(page.locator("[data-inquiry-composer]"));
      expect(overlaps(steps, composer), "inquiry composer overlaps the steps").toBe(false);
      expect(composer.x + composer.width, "composer ends on screen").toBeLessThanOrEqual(size.width);
      await page.locator("#faq details").evaluateAll((items) => items.forEach((d) => d.setAttribute("open", "")));
      await expectNoHorizontalOverflow(page);
    });
  }

  // Supporting pages: no overflow, 44 px targets for their own controls, and the sticky bar
  // never covers the last control on the page.
  for (const size of WIDTHS) {
    test(`${size.width}px: supporting pages fit and keep touch targets`, async ({ page }) => {
      await page.setViewportSize(size);
      for (const path of ["/docs", "/b2b", "/privacy"]) {
        await page.goto(path);
        await page.evaluate(() => document.fonts.ready);
        await expectNoHorizontalOverflow(page);

        const h1 = await box(page.getByRole("heading", { level: 1 }));
        expect(h1.x + h1.width, `${path} heading on screen`).toBeLessThanOrEqual(size.width);
        // Measure the table-of-contents links too, not only the closed summary.
        await page.locator("[data-toc='disclosure'] details").evaluateAll((items) => items.forEach((d) => d.setAttribute("open", "")));

        const targets = page.locator(
          "main a:visible, main button:visible, main summary:visible, main input[type='text']:visible, main select:visible, main label:has(input[type='checkbox']):visible, main label:has(input[type='radio']):visible",
        );
        const count = await targets.count();
        expect(count, `${path} has controls`).toBeGreaterThan(2);
        for (let i = 0; i < count; i++) {
          const target = targets.nth(i);
          const b = await box(target);
          const label = (await target.getAttribute("aria-label")) ?? (await target.innerText()).slice(0, 40);
          expect(b.height, `${path} target height: ${label}`).toBeGreaterThanOrEqual(44);
          expect(b.x + b.width, `${path} on screen: ${label}`).toBeLessThanOrEqual(size.width + 0.5);
        }

        if (path === "/b2b") {
          const stage = await box(page.getByTestId("brand-stage"));
          expect(stage.x + stage.width, "brand preview on screen").toBeLessThanOrEqual(size.width);
          await page.locator("[data-inquiry-composer] button").last().scrollIntoViewIfNeeded();
        }
        const stickyBar = page.locator("[data-sticky-bar]:visible");
        if ((await stickyBar.count()) > 0) {
          await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
          const bar = await box(stickyBar);
          const footerLast = await box(page.getByRole("contentinfo").locator("p").last());
          expect(footerLast.y + footerLast.height, `${path} footer clears the sticky bar`).toBeLessThanOrEqual(bar.y + 0.5);
        }
      }
    });
  }

  test("layout stays stable while the page loads", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      type Shift = PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
        sources?: { node?: Node; previousRect: DOMRectReadOnly; currentRect: DOMRectReadOnly }[];
      };
      const w = window as unknown as { __cls: number; __shifts: string[] };
      w.__cls = 0;
      w.__shifts = [];
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as Shift[]) {
          if (entry.hadRecentInput) continue;
          w.__cls += entry.value;
          for (const s of entry.sources ?? []) {
            const el = s.node instanceof Element ? s.node : s.node?.parentElement;
            const name = el ? `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}.${String(el.className).slice(0, 40)}` : "?";
            w.__shifts.push(`${entry.value.toFixed(3)} ${name} y ${Math.round(s.previousRect.y)}→${Math.round(s.currentRect.y)}`);
          }
        }
      }).observe({ type: "layout-shift", buffered: true });
    });
    await ready(page);
    await page.waitForTimeout(1000);
    const { cls, shifts } = await page.evaluate(() => {
      const w = window as unknown as { __cls: number; __shifts: string[] };
      return { cls: w.__cls, shifts: w.__shifts };
    });
    expect(cls, `layout shifts:\n${shifts.join("\n")}`).toBeLessThan(0.05);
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
    await expect(page.getByRole("heading", { level: 2, name: "Một phần cứng, nhiều cấp dịch vụ." })).toBeInViewport();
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
    await expect(page.getByRole("heading", { level: 2, name: "Bo mạch thật, cỡ thẻ ngân hàng." })).toBeInViewport();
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
