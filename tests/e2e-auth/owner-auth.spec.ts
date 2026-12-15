import { randomInt } from "node:crypto";
import { type Page, expect, test } from "@playwright/test";
import { collectConsoleErrors, expectNoHorizontalOverflow } from "../e2e/helpers";
import { type Card, TEXT, cardsFor, fixture, useOwnSource } from "./fixture";

/**
 * /manage against the integrated preview with real synthetic cards issued by the operator tooling
 * (scripts/e2e-auth.mjs). Each test uses its own card and source address.
 */

const SESSION_COOKIE = "__Host-vagalab_session";

/** Fills and submits the form, and waits for this attempt's own answer (so a previous error cannot pass for it). */
async function signIn(page: Page, card: Card, pin = card.pin): Promise<number> {
  await page.getByLabel("ID thẻ", { exact: true }).fill(card.cardId);
  await page.getByLabel("PIN", { exact: true }).fill(pin);
  const [response] = await Promise.all([
    page.waitForResponse((r) => new URL(r.url()).pathname === "/api/auth/verify-pin"),
    page.getByRole("button", { name: TEXT.submit }).click(),
  ]);
  return response.status();
}

async function expectSignedIn(page: Page, cardId: string) {
  await expect(page.getByTestId("signed-in-card-id")).toHaveText(cardId);
}

/** No PIN, token or card data in any storage script can read. */
async function expectNothingStored(page: Page) {
  const stored = await page.evaluate(() => ({
    local: window.localStorage.length,
    session: window.sessionStorage.length,
    cookie: document.cookie,
  }));
  expect(stored).toEqual({ local: 0, session: 0, cookie: "" });
}

function freshPin(not: string): string {
  for (;;) {
    const pin = `0${String(randomInt(0, 100000)).padStart(5, "0")}`;
    if (pin !== not) return pin;
  }
}

test.beforeEach(async ({ page }) => {
  await useOwnSource(page);
});

test("owner signs in, restores the session, changes the PIN and signs out", async ({ page, context }, testInfo) => {
  const card = cardsFor(testInfo).flow;
  const errors = collectConsoleErrors(page);
  await page.goto(`/manage?cardId=${card.cardId.toLowerCase()}`);

  // ?cardId= only pre-fills the ID.
  await expect(page.getByLabel("ID thẻ", { exact: true })).toHaveValue(card.cardId);
  const pinInput = page.getByLabel("PIN", { exact: true });
  await expect(pinInput).toHaveValue("");
  await expect(pinInput).toHaveAttribute("type", "password");
  await expect(pinInput).toHaveAttribute("inputmode", "numeric");
  await page.getByRole("button", { name: "Hiện PIN: PIN" }).click();
  await expect(pinInput).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Ẩn PIN: PIN" }).click();
  await expect(pinInput).toHaveAttribute("type", "password");

  await pinInput.fill(card.pin);
  await page.getByRole("button", { name: TEXT.submit }).click();
  await expectSignedIn(page, card.cardId);
  await expect(page.getByTestId("card-status")).toHaveText("Chưa kích hoạt");
  await expectNoHorizontalOverflow(page);

  // The session is an HttpOnly, Secure, SameSite=Lax __Host- cookie, accepted on http://localhost.
  const cookies = await context.cookies();
  const session = cookies.find((c) => c.name === SESSION_COOKIE);
  expect(session).toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax", path: "/" });
  expect(session?.value).toMatch(/^[A-Za-z0-9_-]{43}$/);
  await expectNothingStored(page);
  expect(page.url()).not.toContain(card.pin);

  // Refresh restores the session from the cookie.
  await page.reload();
  await expectSignedIn(page, card.cardId);

  // Change PIN: every session ends, the form returns pre-filled.
  const newPin = freshPin(card.pin);
  await page.getByLabel("PIN hiện tại", { exact: true }).fill(card.pin);
  await page.getByLabel("PIN mới", { exact: true }).fill(newPin);
  await page.getByLabel("Nhập lại PIN mới", { exact: true }).fill(newPin);
  await page.getByRole("button", { name: "Đổi PIN", exact: true }).click();
  await expect(page.getByTestId("portal-notice")).toHaveText(TEXT.pinChanged);
  await expect(page.getByLabel("ID thẻ", { exact: true })).toHaveValue(card.cardId);
  expect((await context.cookies()).find((c) => c.name === SESSION_COOKIE)).toBeUndefined();

  // The old cookie no longer opens anything, even if a client kept it.
  const replay = await page.request.get("/api/auth/session", { headers: { Cookie: `${SESSION_COOKIE}=${session?.value}` } });
  expect(replay.status()).toBe(401);
  const replayCard = await page.request.get(`/api/cards/${card.cardId}`, { headers: { Cookie: `${SESSION_COOKIE}=${session?.value}` } });
  expect(replayCard.status()).toBe(401);

  // The old PIN fails with the generic message; the new one works.
  expect(await signIn(page, card)).toBe(401);
  await expect(page.getByTestId("login-error")).toHaveText(TEXT.wrong);
  await expect(page.getByLabel("PIN", { exact: true })).toHaveValue("");
  await signIn(page, card, newPin);
  await expectSignedIn(page, card.cardId);

  // Logout ends the session; reload and back navigation show no private data.
  await page.getByRole("button", { name: TEXT.logout, exact: true }).click();
  await expect(page.getByTestId("portal-notice")).toHaveText(TEXT.signedOut);
  await expect(page.getByTestId("owner-panel")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: TEXT.submit })).toBeVisible();
  await page.goto("/docs");
  await page.goBack();
  await expect(page.getByRole("button", { name: TEXT.submit })).toBeVisible();
  await expect(page.getByTestId("owner-panel")).toHaveCount(0);
  await expectNothingStored(page);
  // 401s from the signed-out session check and the deliberate old-PIN attempt are contract answers.
  expect(errors.filter((e) => !e.startsWith("401 /api/auth/"))).toEqual([]);
});

test("one generic message for a wrong PIN and for cards that cannot sign in", async ({ page }, testInfo) => {
  const card = cardsFor(testInfo).wrong;
  await page.goto("/manage");
  const unknown = { cardId: "ZZZZZZ", pin: "123456" };
  const attempts: Card[] = [
    { cardId: card.cardId, pin: card.pin === "000000" ? "000001" : "000000" },
    unknown,
    fixture.shared.quarantined,
    fixture.shared.provisioned,
    fixture.shared.retired,
  ];
  for (const attempt of attempts) {
    expect(await signIn(page, attempt)).toBe(401);
    await expect(page.getByTestId("login-error")).toHaveText(TEXT.wrong);
    await expect(page.getByTestId("owner-panel")).toHaveCount(0);
  }
  // Format problems are caught before any request, next to the field.
  await page.getByLabel("ID thẻ", { exact: true }).fill("ABC");
  await page.getByLabel("PIN", { exact: true }).fill("12");
  await page.getByRole("button", { name: TEXT.submit }).click();
  await expect(page.getByLabel("ID thẻ", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("ID thẻ", { exact: true })).toBeFocused();
  await expect(page.getByLabel("PIN", { exact: true })).toHaveAttribute("aria-invalid", "true");
});

test("the sixth attempt on a card is rate limited and the button waits", async ({ page }, testInfo) => {
  const card = cardsFor(testInfo).limit;
  await page.goto("/manage");
  const wrong = card.pin === "999999" ? "999998" : "999999";
  for (let i = 0; i < 5; i++) {
    expect(await signIn(page, { cardId: card.cardId, pin: wrong })).toBe(401);
    await expect(page.getByTestId("login-error")).toHaveText(TEXT.wrong);
  }
  // Even the right PIN is refused now: the limit is checked before the PIN.
  await useOwnSource(page);
  expect(await signIn(page, card)).toBe(429);
  await expect(page.getByTestId("login-error")).toContainText("Đã thử quá nhiều lần");
  await expect(page.getByTestId("login-error")).toContainText("15 phút");
  await expect(page.getByRole("button", { name: TEXT.submit })).toBeDisabled();
  await expect(page.getByTestId("owner-panel")).toHaveCount(0);
});

test("a link for another card never switches the signed-in card", async ({ page }, testInfo) => {
  const cards = cardsFor(testInfo);
  const signedIn = cards.mismatch;
  const other = cards.storage;
  await page.goto("/manage");
  await signIn(page, signedIn);
  await expectSignedIn(page, signedIn.cardId);

  await page.goto(`/manage?cardId=${other.cardId}`);
  await expectSignedIn(page, signedIn.cardId);
  await expect(page.getByTestId("card-mismatch")).toContainText(other.cardId);
  await page.getByRole("button", { name: `Đăng xuất để mở thẻ ${other.cardId}` }).click();
  await expect(page.getByTestId("portal-notice")).toHaveText(TEXT.signedOut);
  await expect(page.getByLabel("ID thẻ", { exact: true })).toHaveValue(other.cardId);

  // The signed-in session cannot read another card through the API either.
  await signIn(page, signedIn);
  await expectSignedIn(page, signedIn.cardId);
  const cross = await page.request.get(`/api/cards/${other.cardId}`);
  expect(cross.status()).toBe(404);
});

test("a suspended card can sign in and sees the suspension", async ({ page }, testInfo) => {
  const card = cardsFor(testInfo).suspended;
  await page.goto("/manage");
  await signIn(page, card);
  await expectSignedIn(page, card.cardId);
  await expect(page.getByTestId("suspended-notice")).toBeVisible();
  // Slice 5: a suspended card cannot save a destination and its URL stays the generic 404.
  await expect(page.getByRole("button", { name: TEXT.save })).toBeDisabled();
  const tap = await page.request.get(`/t/${card.cardId}`, { maxRedirects: 0 });
  expect(tap.status()).toBe(404);
});

test("an ended session clears the private view", async ({ page, context }, testInfo) => {
  const card = cardsFor(testInfo).storage;
  await page.goto("/manage");
  await signIn(page, card);
  await expectSignedIn(page, card.cardId);
  await expectNothingStored(page);

  // The server-side session ends (here: the cookie is gone). The next check clears the screen.
  await context.clearCookies();
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByTestId("portal-notice")).toHaveText(TEXT.expired);
  await expect(page.getByTestId("owner-panel")).toHaveCount(0);
  await expect(page.getByLabel("ID thẻ", { exact: true })).toHaveValue(card.cardId);
});

test("sign-in works with the keyboard alone and errors take focus", async ({ page }, testInfo) => {
  const card = cardsFor(testInfo).keyboard;
  await page.goto("/manage");
  const cardInput = page.getByLabel("ID thẻ", { exact: true });
  await cardInput.focus();
  await page.keyboard.type(card.cardId.toLowerCase());
  await expect(cardInput).toHaveValue(card.cardId);
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("PIN", { exact: true })).toBeFocused();
  await page.keyboard.type("12a3 4");
  await expect(page.getByLabel("PIN", { exact: true })).toHaveValue("1234");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Hiện PIN: PIN" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: TEXT.submit })).toBeFocused();

  // A short PIN: inline error, focus goes back to the PIN field.
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("PIN", { exact: true })).toBeFocused();
  await expect(page.getByLabel("PIN", { exact: true })).toHaveAttribute("aria-invalid", "true");

  // The real PIN by keyboard, submitted with Enter.
  await page.getByLabel("PIN", { exact: true }).fill("");
  await page.keyboard.type(card.pin);
  await page.keyboard.press("Enter");
  await expectSignedIn(page, card.cardId);

  // Every control keeps a 44 px target.
  for (const button of await page.getByRole("button").all()) {
    const box = await button.boundingBox();
    if (box) expect(box.height).toBeGreaterThanOrEqual(44);
  }
  await expectNoHorizontalOverflow(page);
});
