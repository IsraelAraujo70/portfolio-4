import { expect, test, type Page } from "@playwright/test";
import { orders } from "../src/orders";

const rooms = ["anabasis", "divein", "agents", "auction", "monitor"];
const fix = (page: Page, id: string) => page.locator(`#${id} .fix`).click();

test("the order model matches what the page says", () => {
  const broken = orders(false);
  expect(broken).toHaveLength(20);
  expect(broken.filter((n) => n === 2)).toHaveLength(18);
  expect(orders(true)).toEqual([1, 1, 1, 1]);
});

test("one click charges twice until it is fixed", async ({ page }) => {
  await page.goto("/?lang=en");
  const shop = page.locator("#anabasis");
  await shop.getByRole("button", { name: "Buy for $40" }).click();
  await expect(shop.locator(".bill li").last()).toContainText("$80.00");
  await expect(shop.locator(".orders i.bad")).toHaveCount(18);
  await fix(page, "anabasis");
  await expect(shop.locator(".orders i")).toHaveCount(4);
  await expect(shop.locator(".orders i.bad")).toHaveCount(0);
  await shop.getByRole("button", { name: "Buy for $40" }).click();
  await expect(shop.locator(".bill li").last()).toContainText("$40.00");
  await expect(shop.locator(".bill li").nth(1)).toContainText("refused");
});

test("fixing the shop leaves its buttons where they were", async ({ page }) => {
  await page.goto("/?lang=en");
  const buy = page.locator("#anabasis .buy");
  const top = () =>
    buy.evaluate((el) => el.getBoundingClientRect().top + scrollY);
  const before = await top();
  await fix(page, "anabasis");
  await expect(page.locator("#anabasis .stamp")).toHaveText("PAID ONCE");
  expect(Math.abs((await top()) - before)).toBeLessThan(6);
});

test("the form refuses busy hands, then DiveIn fills it and asks before saving", async ({
  page,
}) => {
  await page.goto("/?lang=en");
  const desk = page.locator("#divein");
  const title = desk.getByLabel("Title");
  await title.press("a");
  await expect(title).toHaveValue("");
  await expect(desk.locator(".says")).toContainText("Both your hands");
  await fix(page, "divein");
  await expect(desk.getByLabel("Price")).toHaveValue("$40", { timeout: 15000 });
  await expect(desk.locator(".says")).not.toContainText("Saved");
  await desk.getByRole("button", { name: "Save it" }).click();
  await expect(desk.locator(".says")).toContainText("Saved");
});

test("the agent steals focus at most three times, and never once fixed", async ({
  page,
}) => {
  await page.goto("/?lang=en");
  const text = page.locator("#agents textarea");
  for (let i = 0; i < 3; i++) {
    await text.click();
    await page.keyboard.type("hi");
    await expect(text).not.toBeFocused();
  }
  await text.click();
  await page.keyboard.type("free");
  await page.waitForTimeout(900);
  await expect(text).toBeFocused();
  await fix(page, "agents");
  await expect(page.locator("#agents .says")).toContainText("10 characters");
  await expect(text).toBeFocused();
});

test("fixing the auction answers the bid that was waiting", async ({
  page,
}) => {
  await page.goto("/?lang=en");
  const room = page.locator("#auction");
  await room.getByRole("button", { name: "Bid $500" }).click();
  await page.waitForTimeout(900);
  await expect(room.locator(".bid")).toBeDisabled();
  await fix(page, "auction");
  await expect(room.locator(".clock")).toHaveText("0.69");
  await expect(room.locator(".bid")).toBeEnabled();
});

test("the window moves by keyboard and stops loading the CPU once fixed", async ({
  page,
}) => {
  await page.goto("/?lang=en");
  const load = async () =>
    parseInt((await page.locator("#monitor .load b").textContent())!);
  const pane = page.locator("#monitor .pane");
  await pane.focus();
  for (let i = 0; i < 8; i++)
    await pane.press(i % 2 ? "ArrowLeft" : "ArrowRight");
  await expect.poll(load).toBeGreaterThan(60);
  await fix(page, "monitor");
  await expect.poll(load).toBeLessThan(12);
  await pane.press("ArrowUp");
  await page.waitForTimeout(300);
  expect(await load()).toBeLessThan(12);
});

test("someone in a hurry fixes it all at once", async ({ page }) => {
  await page.goto("/?lang=en");
  await expect(page.locator(".meter b")).toHaveText("6 bugging you");
  await page.locator(".frame").click();
  await expect(page.locator(".meter b")).toHaveText("5 bugging you");
  await page.getByRole("button", { name: "I’m in a hurry" }).click();
  await expect(page.locator(".meter b")).toHaveText("Nothing bugs you");
  await expect(page.locator("#work .room.fixed")).toHaveCount(5);
});

for (const lang of ["en", "pt"])
  test(`fits the screen with no errors in ${lang}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto("/?lang=" + lang);
    for (const id of [...rooms, "about", "contact"])
      await expect(page.locator("#" + id)).toBeVisible();
    for (const summary of await page.locator("summary").all())
      await summary.click();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      await page.evaluate(() =>
        [...document.querySelectorAll("main *, footer *, header *")]
          .filter(
            (el) =>
              !el.closest(".toy, .frame, [hidden]") &&
              el.checkVisibility() &&
              el.getBoundingClientRect().right > innerWidth + 1,
          )
          .map((el) => el.tagName + "." + el.className),
      ),
    ).toEqual([]);
    // Toys may tilt past the edge, but never the controls inside them.
    for (const control of await page.locator("#work button:visible").all()) {
      const box = (await control.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(
        page.viewportSize()!.width + 2,
      );
    }
    if (lang === "pt")
      expect(await page.locator("body").innerText()).not.toMatch(
        /\b(the|you|fix it|below)\b/i,
      );
    expect(errors).toEqual([]);
  });

test("old Hail links open DiveIn", async ({ page }) => {
  await page.goto("/?lang=en#hail");
  await expect(page).toHaveURL(/#divein$/);
  await expect(page.locator("#divein h2")).toBeInViewport();
});

test("the ending leads to the next thing still broken", async ({ page }) => {
  await page.goto("/?lang=en");
  await page.locator(".frame").click();
  await fix(page, "anabasis");
  await page.getByRole("button", { name: "4 fixes left" }).click();
  await expect(page.locator("#divein h2")).toBeInViewport();
});

test("Pingo works without the AI and walks through a bug", async ({ page }) => {
  await page.goto("/?lang=en");
  await page.locator(".meter").click();
  const guide = page.getByRole("dialog", { name: "Pingo, the guide" });
  await guide.getByRole("button", { name: "Show me a bug" }).click();
  await expect(page.locator("#anabasis .stamp")).toHaveText("CHARGED 2×");
  await guide.getByRole("button", { name: "Next →" }).click();
  await expect(page.locator("#anabasis")).toHaveClass(/fixed/);
  await page.keyboard.press("Escape");
  await expect(guide).toBeHidden();
  await expect(page.locator(".meter")).toBeFocused();
});

test("Pingo asks the server in the page language and follows its steps", async ({
  page,
}) => {
  let sent: Record<string, unknown> = {};
  await page.route("/api/pingo", async (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: { enabled: true } });
    sent = route.request().postDataJSON();
    await route.fulfill({
      json: {
        reply: "Lances em 0,69 s.",
        steps: [{ target: "latency", caption: "Veja." }],
        cards: [{ title: "Tempo", blocks: [{ kind: "figure", plot: "bid" }] }],
      },
    });
  });
  await page.goto("/?lang=pt");
  await page.locator(".meter").click();
  await page.getByLabel("Faça uma pergunta ao Pingo").fill("E o leilão?");
  await page.keyboard.press("Enter");
  await expect(page.locator("#guide .reply")).toHaveText("Lances em 0,69 s.");
  await expect(page.locator("#guide figure")).toContainText("21,60s");
  await expect(page.locator("#auction")).toHaveClass(/fixed/);
  expect(sent).toEqual({
    text: "E o leilão?",
    lang: "pt",
    focus: null,
    recent: [],
  });
});
