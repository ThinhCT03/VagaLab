import { expect, test, type Locator, type Page } from "@playwright/test";
import { clickPrimaryNav, collectConsoleErrors, expectNoHorizontalOverflow, usesMobileMenu } from "./helpers";

const PAGES = [
  {
    path: "/docs",
    heading: "Chạm thẻ đúng cách. Kết nối dễ dàng.",
    title: "Hướng dẫn sử dụng · VagaLab",
    description: /iPhone và Android/,
  },
  {
    path: "/b2b",
    heading: "Mang thương hiệu của bạn lên từng đường mạch.",
    title: "Doanh nghiệp · VagaLab",
    description: /doanh nghiệp/,
  },
  {
    path: "/privacy",
    heading: "Dữ liệu của bạn, nói rõ từng phần.",
    title: "Quyền riêng tư (bản nháp) · VagaLab",
    description: /Bản nháp/,
  },
] as const;

/** Bottom edge of the sticky navbar, which anchored headings must clear. */
async function navBottom(page: Page): Promise<number> {
  const nav = await page.getByRole("banner").boundingBox();
  return nav ? nav.y + nav.height : 0;
}

async function expectBelowNavbar(page: Page, heading: Locator): Promise<void> {
  await expect(heading).toBeInViewport();
  const box = await heading.boundingBox();
  expect(box, "heading has a box").not.toBeNull();
  expect(box!.y).toBeGreaterThanOrEqual((await navBottom(page)) - 1);
}

test.beforeEach(async ({ page }) => {
  // Instant anchor jumps make positions deterministic.
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test.describe("supporting pages", () => {
  for (const p of PAGES) {
    test(`${p.path} renders its own heading, title and Vietnamese metadata`, async ({ page }) => {
      const errors = collectConsoleErrors(page);
      const response = await page.goto(p.path);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1, name: p.heading })).toBeVisible();
      await expect(page).toHaveTitle(p.title);
      await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", p.description);
      await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", p.title);
      await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute("content", "vi_VN");
      // No invented canonical URL, preview image or structured data.
      await expect(page.locator('meta[property="og:url"], meta[property="og:image"], script[type="application/ld+json"]')).toHaveCount(0);
      await expect(page.getByText("Trang đang được xây dựng")).toHaveCount(0);
      await expectNoHorizontalOverflow(page);
      expect(errors).toEqual([]);
    });
  }

  test("home metadata has Open Graph defaults", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle("VagaLab · Signature NFC Card");
    await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute("content", "VagaLab");
  });
});

test.describe("/docs", () => {
  test("lists nine sections, each marked as available at release or planned", async ({ page }) => {
    await page.goto("/docs");
    const sections = page.locator("[data-doc-section]");
    await expect(sections).toHaveCount(9);
    await expect(page.locator('[data-doc-section] [data-doc-status="planned"]')).not.toHaveCount(0);
    await expect(page.getByTestId("docs-status")).toContainText("chưa phát hành");
    await expect(page.locator("#iphone, #android").getByText(/khác nhau theo/).first()).toBeVisible();
  });

  test("table of contents anchors land below the navbar", async ({ page }) => {
    await page.goto("/docs");
    const mobile = (page.viewportSize()?.width ?? 1280) < 1024;
    const toc = page.locator(mobile ? "[data-toc='disclosure']" : "[data-toc='rail']");
    await expect(toc).toBeVisible();
    const links = toc.locator("a"); // hidden from the a11y tree while the disclosure is closed
    await expect(links).toHaveCount(9);

    for (const index of mobile ? [0, 5, 8] : [0, 3, 5, 8]) {
      if (mobile) {
        const details = toc.locator("details");
        if (!(await details.evaluate((d: HTMLDetailsElement) => d.open))) await toc.locator("summary").click();
      }
      const link = links.nth(index);
      const id = (await link.getAttribute("href"))!.slice(1);
      await link.click();
      await expect(page).toHaveURL(new RegExp(`#${id}$`));
      await expectBelowNavbar(page, page.locator(`#${id}-title`));
    }
  });

  test("a deep link opens the section clear of the navbar", async ({ page }) => {
    await page.goto("/docs#ma-pin");
    await expectBelowNavbar(page, page.locator("#ma-pin-title"));
  });
});

test.describe("cross-page navigation", () => {
  test("navbar section links reach home anchors from a supporting page", async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await page.goto("/docs");
    await clickPrimaryNav(page, "Bảng giá");
    await expect(page).toHaveURL(/\/#pricing$/);
    await expectBelowNavbar(page, page.locator("#pricing h2").first());
    expect(errors).toEqual([]);
  });

  test("footer links work from /privacy and /b2b", async ({ page }) => {
    await page.goto("/privacy");
    await page.getByRole("contentinfo").getByRole("link", { name: "Hỏi đáp" }).click();
    await expect(page).toHaveURL(/\/#faq$/);
    await expectBelowNavbar(page, page.locator("#faq h2").first());

    await page.goto("/b2b");
    await page.getByRole("contentinfo").getByRole("link", { name: "Hướng dẫn" }).click();
    await expect(page).toHaveURL(/\/docs$/);
    await page.getByRole("contentinfo").getByRole("link", { name: "Quyền riêng tư" }).click();
    await expect(page).toHaveURL(/\/privacy$/);
  });

  test("supporting pages reach /manage and the business page", async ({ page }) => {
    await page.goto("/privacy");
    if (usesMobileMenu(page)) {
      await page.getByRole("button", { name: "Mở menu" }).click();
      await page.getByRole("dialog", { name: "Menu chính" }).getByRole("link", { name: "Quản lý thẻ" }).click();
    } else {
      await page.getByRole("banner").getByRole("link", { name: "Quản lý thẻ" }).click();
    }
    await expect(page).toHaveURL(/\/manage$/);
    // /manage uses the portal layout without the storefront navbar.
    await page.goto("/docs");
    await clickPrimaryNav(page, "Doanh nghiệp");
    await expect(page).toHaveURL(/\/b2b$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Mang thương hiệu");
  });
});

test.describe("/b2b brand preview", () => {
  const input = (page: Page) => page.getByTestId("brand-input");
  const lines = (page: Page) => page.locator("[data-brand-line]");

  test.beforeEach(async ({ page }) => {
    await page.goto("/b2b");
    await page.evaluate(() => document.fonts.ready);
  });

  test("shows the fictional example, labelled as an illustration", async ({ page }) => {
    const stage = page.getByTestId("brand-stage");
    await expect(stage.getByText("Minh họa", { exact: true })).toBeVisible();
    await expect(input(page)).toHaveValue("Lumen Studio");
    await expect(lines(page)).toHaveText(["Lumen Studio"]);
    await expect(page.getByTestId("brand-monogram")).toHaveText("L");
    await expect(page.getByTestId("brand-reset")).toBeDisabled();
    await expect(page.getByText(/duyệt kỹ thuật/).first()).toBeVisible();
  });

  test("updates the card as the visitor types, including Vietnamese diacritics", async ({ page }) => {
    await input(page).fill("ánh dương");
    await expect(lines(page)).toHaveText(["ánh dương"]);
    await expect(page.getByTestId("brand-monogram")).toHaveText("Á");
    await expect(page.getByText("9/24")).toBeVisible();
  });

  test("caps the name at 24 characters and keeps long names inside the card", async ({ page }) => {
    await input(page).fill("Công ty Cổ phần Đổi Mới Sáng Tạo Việt Nam");
    const value = await input(page).inputValue();
    expect([...new Intl.Segmenter("vi", { granularity: "grapheme" }).segment(value)]).toHaveLength(24);
    await expect(page.getByText("24/24")).toBeVisible();
    await expect(lines(page)).toHaveCount(2);

    const stage = (await page.getByTestId("brand-stage").boundingBox())!;
    for (const line of await lines(page).all()) {
      const b = (await line.boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(stage.x);
      expect(b.x + b.width).toBeLessThanOrEqual(stage.x + stage.width * 0.62); // left of the NFC zone
    }
  });

  test("falls back to the example when cleared and resets on request", async ({ page }) => {
    await input(page).fill("");
    await expect(lines(page)).toHaveText(["Lumen Studio"]);
    await input(page).fill("Nova");
    const reset = page.getByTestId("brand-reset");
    await expect(reset).toBeEnabled();
    await reset.click();
    await expect(input(page)).toHaveValue("Lumen Studio");
    await expect(lines(page)).toHaveText(["Lumen Studio"]);
  });
});

test.describe("/b2b inquiry", () => {
  const composer = (page: Page) => page.locator("#yeu-cau [data-inquiry-composer]");
  const message = (page: Page) => composer(page).locator("[data-inquiry-message]");
  const quantity = (page: Page) => composer(page).getByLabel("Số lượng dự kiến");

  test("closed state shows status only: no channel buttons or fake registration", async ({ page }) => {
    await page.goto("/b2b#yeu-cau");
    const section = page.locator("#yeu-cau");
    await expect(section.locator("[data-inquiry-state]")).toHaveAttribute("data-inquiry-state", "closed");
    await expect(section.locator("[data-inquiry-channel]")).toHaveCount(0);
    await expect(page.locator("a[href*='zalo.me'], a[href*='m.me']")).toHaveCount(0);
    await expect(page.locator("form")).toHaveCount(0);
    await expect(page.locator("input[type='email'], input[type='tel']")).toHaveCount(0);
    await expect(page.getByText(/đăng ký thành công|đã đăng ký|đặt hàng thành công/i)).toHaveCount(0);
  });

  test("builds the message from the chosen options", async ({ page }) => {
    await page.goto("/b2b#yeu-cau");
    await composer(page).getByLabel("Mục đích").selectOption({ label: "Hội nghị và sự kiện công nghệ" });
    await quantity(page).fill("1200");
    await composer(page).getByLabel("Bao bì quà tặng").check();
    await composer(page).getByLabel(/Quan tâm bộ mica/).check();
    await composer(page).getByLabel("Thời gian mong muốn").selectOption({ label: "1–3 tháng" });
    const text = await message(page).inputValue();
    expect(text).toContain("Mục đích: hội nghị hoặc sự kiện công nghệ.");
    expect(text).toContain("Số lượng dự kiến: khoảng 1.200 thẻ.");
    expect(text).toContain("Nhận diện mong muốn: logo hoặc tên thương hiệu trên mặt trước, bao bì quà tặng.");
    expect(text).toContain("Bộ mica bảo vệ: có quan tâm.");
    expect(text).toContain("Thời gian mong muốn: trong 1–3 tháng.");
  });

  test("validates the quantity and disables copying until it is fixed", async ({ page }) => {
    await page.goto("/b2b#yeu-cau");
    const copy = composer(page).getByRole("button", { name: "Sao chép lời nhắn" });
    for (const [raw, error] of [
      ["0", "Số lượng dự kiến tối thiểu là 1 thẻ."],
      ["abc", "Số lượng là số nguyên, ví dụ 50."],
      ["20000", "Nhập tối đa 10.000 ở đây; số lớn hơn hãy ghi rõ khi trao đổi."],
    ] as const) {
      await quantity(page).fill(raw);
      await expect(composer(page).locator("[data-quantity-error]")).toHaveText(error);
      await expect(quantity(page)).toHaveAttribute("aria-invalid", "true");
      await expect(copy).toBeDisabled();
    }
    await quantity(page).fill("80");
    await expect(composer(page).locator("[data-quantity-error]")).toHaveCount(0);
    await expect(copy).toBeEnabled();
  });

  test("never copies the preview brand name into the message", async ({ page }) => {
    await page.goto("/b2b");
    await page.getByTestId("brand-input").fill("Công ty Thử Nghiệm");
    await expect(message(page)).not.toHaveValue(/Thử Nghiệm/);
  });

  test("adds only allowlisted campaign codes", async ({ page }) => {
    await page.goto("/b2b?ma=demo01#yeu-cau");
    await expect(message(page)).toHaveValue(/\nMã: DEMO01$/);
    for (const raw of ["123456", "8X92AZ", "%3Cb%3Ex"]) {
      await page.goto(`/b2b?ma=${raw}#yeu-cau`);
      await expect(message(page)).not.toHaveValue(/Mã:/);
    }
  });

  test("copies with the Clipboard API", async ({ page, context, browserName }) => {
    test.skip(browserName !== "chromium", "clipboard permissions are Chromium-only in Playwright");
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/b2b#yeu-cau");
    await composer(page).getByRole("button", { name: "Sao chép lời nhắn" }).click();
    await expect(composer(page).locator("[data-copy-status]")).toHaveText("Đã sao chép vào bộ nhớ tạm.");
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied.replace(/\r\n/g, "\n")).toBe(await message(page).inputValue());
  });

  test("falls back to selected text when the clipboard is refused", async ({ page }) => {
    await page.goto("/b2b#yeu-cau");
    await page.evaluate(() =>
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText: () => Promise.reject(new Error("denied")) },
      }),
    );
    await composer(page).getByRole("button", { name: "Sao chép lời nhắn" }).click();
    await expect(composer(page).locator("[data-copy-status]")).toContainText("Ctrl+C");
    await expect(message(page)).toBeFocused();
    const selected = await message(page).evaluate((el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd));
    expect(selected).toBe(await message(page).inputValue());
  });
});

test.describe("privacy and data handling", () => {
  test("interacting with /b2b sends nothing and stores nothing", async ({ page, context }) => {
    const foreign: string[] = [];
    const posts: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.protocol.startsWith("http") && !url.host.startsWith("localhost") && !url.host.startsWith("127.0.0.1")) {
        foreign.push(request.url());
      }
      if (request.method() !== "GET" && request.method() !== "HEAD") posts.push(`${request.method()} ${url.pathname}`);
    });
    const popups: string[] = [];
    context.on("page", (p) => popups.push(p.url()));

    await page.goto("/b2b");
    await page.getByTestId("brand-input").fill("Bí Mật Riêng");
    const composer = page.locator("#yeu-cau [data-inquiry-composer]");
    await composer.getByLabel("Số lượng dự kiến").fill("300");
    await composer.getByLabel("Màu hoặc họa tiết PCB riêng").check();
    await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }));
    await composer.getByRole("button", { name: "Sao chép lời nhắn" }).click();
    await page.waitForTimeout(300);

    expect(foreign).toEqual([]);
    expect(posts).toEqual([]);
    expect(popups).toEqual([]);
    const storage = await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length, cookie: document.cookie }));
    expect(storage).toEqual({ local: 0, session: 0, cookie: "" });
    expect(await context.cookies()).toEqual([]);
  });

  test("/privacy is a visible draft with pending operator details", async ({ page }) => {
    await page.goto("/privacy");
    const draft = page.getByTestId("privacy-draft");
    await expect(draft).toContainText("Bản nháp");
    await expect(draft).toContainText("chưa phải chính sách chính thức");
    await expect(page.locator("[data-privacy-section]")).toHaveCount(15);
    await expect(page.locator("[data-privacy-scope='current']").first()).toBeVisible();
    await expect(page.locator("[data-privacy-scope='planned']")).not.toHaveCount(0);
    const operator = page.locator("#van-hanh");
    await expect(operator.locator("[data-pending-field]")).toHaveCount(4);
    await expect(operator.locator("[data-pending-field]").first()).toContainText("Chờ xác nhận");
    for (const link of await page.locator("#pham-vi a[href^='https://']").all()) {
      await expect(link).toHaveAttribute("href", /chinhphu\.vn/);
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
  });

  test("sticky bar appears on /docs and /b2b on phones but not on the reading page", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    for (const [path, count] of [["/docs", 1], ["/b2b", 1], ["/privacy", 0]] as const) {
      await page.goto(path);
      await expect(page.locator("[data-sticky-bar]")).toHaveCount(count);
    }
  });
});
