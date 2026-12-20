import { expect, test, type Page } from "@playwright/test";
import { collectConsoleErrors, expectNoHorizontalOverflow } from "./helpers";

const DARK = "rgb(11, 12, 14)";
const LIGHT = "rgb(250, 249, 246)";
const ENGLISH = [
  { path: "/en", vi: "/" },
  { path: "/en/docs", vi: "/docs" },
  { path: "/en/b2b", vi: "/b2b" },
  { path: "/en/privacy", vi: "/privacy" },
  { path: "/en/manage", vi: "/manage" },
] as const;

/** Lowest WCAG contrast of visible text against its nearest opaque background, with the text. */
async function lowContrast(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const rgba = (color: string): number[] => {
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = color;
      canvas.fillRect(0, 0, 1, 1);
      return [...canvas.getImageData(0, 0, 1, 1).data];
    };
    const luminance = (c: number[]) => {
      const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const failures: string[] = [];
    for (const element of document.querySelectorAll<HTMLElement>("main *, header *, footer *")) {
      const text = [...element.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent?.trim()).join("");
      // Drawings and the decorative phone mock have fixed colours of their own.
      if (!text || element.closest("svg, .theme-dark, [aria-hidden=true], .sr-only, :disabled") || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const layers: number[][] = [];
      let gradient = false;
      for (let node: HTMLElement | null = element; node; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.backgroundImage !== "none") gradient = true;
        const layer = rgba(style.backgroundColor);
        if (layer[3]! > 0) layers.push(layer);
        if (layer[3] === 255) break;
      }
      if (gradient) continue;
      const over = (top: number[], under: number[]) => [0, 1, 2].map((i) => (top[i]! * top[3]!) / 255 + under[i]! * (1 - top[3]! / 255));
      const background = layers.reverse().reduce((under, top) => over(top, under), [255, 255, 255]);
      const colour = over(rgba(getComputedStyle(element).color), background);
      const [a, b] = [luminance(colour), luminance(background)];
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (ratio < 4.5) failures.push(`${ratio.toFixed(2)} "${text.slice(0, 40)}"`);
    }
    return failures;
  });
}

test.describe("light and dark", () => {
  test("starts dark, switches, survives navigation without a flash and leaves no trace when dark again", async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/docs");
    const body = page.locator("body");
    await expect(body).toHaveCSS("background-color", DARK);
    await page.getByRole("button", { name: "Chuyển sang giao diện sáng" }).click();
    await expect(body).toHaveCSS("background-color", LIGHT);
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#FAF9F6");

    // The attribute is there before the body is parsed, so the dark page is never painted.
    await page.addInitScript(() => {
      new MutationObserver((_records, observer) => {
        if (!document.body) return;
        (window as unknown as { themeAtBody: string | undefined }).themeAtBody = document.documentElement.dataset.theme;
        observer.disconnect();
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto("/en/manage");
    expect(await page.evaluate(() => (window as unknown as { themeAtBody?: string }).themeAtBody)).toBe("light");
    await expect(body).toHaveCSS("background-color", LIGHT);

    await page.getByRole("button", { name: "Switch to dark mode" }).click();
    await expect(body).toHaveCSS("background-color", DARK);
    expect(await page.evaluate(() => localStorage.length)).toBe(0);
    expect(errors).toEqual([]);
  });

  for (const path of ["/", "/docs", "/b2b", "/privacy", "/manage"]) {
    test(`${path} text keeps 4.5:1 in light mode`, async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem("vagalab-theme", "light"));
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await lowContrast(page)).toEqual([]);
    });
  }
});

test.describe("language", () => {
  for (const { path, vi } of ENGLISH) {
    test(`${path} is fully English and links back to ${vi}`, async ({ page, request }) => {
      const errors = collectConsoleErrors(page);
      // The language is in the served HTML, not added by script.
      expect(await (await request.get(path)).text()).toMatch(/<html[^>]* lang="en"/);
      expect(await (await request.get(vi)).text()).toMatch(/<html[^>]* lang="vi"/);
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoHorizontalOverflow(page);
      const leftovers = await page.evaluate(() => {
        const texts: string[] = [];
        for (const element of document.querySelectorAll("body *:not(script):not(style)")) {
          // The card drawing shows the real print, which is Vietnamese.
          if (element.closest("[lang=vi], svg")) continue;
          for (const node of element.childNodes) if (node.nodeType === Node.TEXT_NODE) texts.push(node.textContent ?? "");
          for (const name of ["aria-label", "alt", "title", "placeholder"]) texts.push(element.getAttribute(name) ?? "");
        }
        return texts.filter((text) => /[ăâđêôơưĂÂĐÊÔƠƯ\u1EA0-\u1EF9]/.test(text.replaceAll(/[\d\s]đ|NĐ-CP/g, "")));
      });
      // Fictitious personal names stay Vietnamese.
      expect(leftovers.filter((text) => !/Trần Minh An/i.test(text))).toEqual([]);

      await page.getByTestId("language-switch").click();
      await expect(page).toHaveURL((url) => url.pathname === vi);
      await expect(page.locator("html")).toHaveAttribute("lang", "vi");
      expect(errors).toEqual([]);
    });
  }

  test("switching keeps the query and the anchor", async ({ page }) => {
    await page.goto("/manage?cardId=2A2A2A&setup=1");
    await page.getByTestId("language-switch").click();
    await expect(page).toHaveURL(/\/en\/manage\?cardId=2A2A2A&setup=1$/);
    await expect(page.getByLabel("Card ID", { exact: true })).toHaveValue("2A2A2A");
    await page.goto("/#faq");
    await page.getByTestId("language-switch").click();
    await expect(page).toHaveURL(/\/en#faq$/);
  });

  test("/en/manage is noindex and not cached", async ({ request }) => {
    const { "x-robots-tag": robots, "cache-control": cache } = (await request.get("/en/manage")).headers();
    expect(robots).toContain("noindex");
    expect(cache).toBe("no-store");
  });
});
