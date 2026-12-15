import { test, expect } from "@playwright/test";

test("switching between the lake and this device's workspace keeps the in-progress mission", async ({
  page,
  isMobile,
}) => {
  await page.goto("/#anabasis");
  await page.getByRole("button", { name: "Start the challenge →" }).click();
  const worker = page.locator("[data-worker=A]");
  await worker.click();
  await page
    .locator("#project [data-view=" + (isMobile ? "iphone" : "desktop") + "]")
    .click();
  await expect(worker).toContainText("Pay $100");
  await worker.click();
  await page.locator("#top [data-view=lake]").click();
  await expect(page.locator(".payout strong")).toHaveText("$100");
  await expect(page.locator("#project")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#project")).toBeHidden();
});

test("phones offer the lake and the iPhone, larger screens the lake and the desktop", async ({
  page,
  isMobile,
}) => {
  const [own, other] = isMobile ? ["iphone", "desktop"] : ["desktop", "iphone"];
  await page.goto("/?view=" + other);
  await expect(page.locator("body")).toHaveAttribute("data-mode", own);
  await expect(page).toHaveURL(new RegExp("view=" + own));
  await page.locator("#top [data-view=lake]").click();
  await expect(page.locator("#top [data-view=" + own + "]")).toBeVisible();
  await expect(page.locator("#top [data-view=" + other + "]")).toBeHidden();
});

test("narrowing the desktop to phone size moves it to the iPhone view", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Phones never offer the desktop view");
  await page.goto("/?view=desktop");
  await page.setViewportSize({ width: 600, height: 900 });
  await expect(page.locator("body")).toHaveAttribute("data-mode", "iphone");
  await expect(page.locator("#top [data-view=iphone]")).toBeVisible();
  await expect(page.locator("#top [data-view=desktop]")).toBeHidden();
});

test("desktop windows move, minimize, restore and maximize", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Phones never offer the desktop view");
  await page.goto("/?view=desktop");
  await page.locator("[data-app=about]").click();
  const win = page.getByRole("dialog", { name: "About" });
  const grip = win.locator(".window-head");
  const rect = await grip.boundingBox();
  const title = await win.locator(".window-head b").boundingBox();
  if (!rect || !title) throw Error("No title bar");
  // Grab the title: the window lights have finger-sized hit areas around them.
  await page.mouse.move(title.x + title.width / 2, title.y + title.height / 2);
  await page.mouse.down();
  await page.mouse.move(title.x + title.width / 2, title.y + 50, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(async () => (await grip.boundingBox())?.y)
    .toBeGreaterThan(rect.y + 20);
  await win.getByLabel("Minimize window").click();
  await expect(win).toBeHidden();
  await page.locator("[data-app=about]").click();
  await win.getByLabel("Maximize window").click();
  await expect(win.getByLabel("Restore window")).toBeVisible();
  await win.getByLabel("Close window").click();
  await expect(win).toBeHidden();
  await page.locator("[data-app=work]").click();
  await page.locator(".projects [data-study=agents]").click();
  await expect(page.locator("#project")).toBeVisible();
  await page.locator("#project .lights button").first().click();
  await expect(page.getByRole("dialog", { name: "Projects" })).toBeVisible();
});

test("iPhone apps open at their title and close back to the home screen", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "Only phones offer the iPhone view");
  await page.goto("/");
  await page.locator("#top [data-view=iphone]").click();
  for (const id of ["anabasis", "hail", "agents", "auction"]) {
    await page.locator("[data-app=" + id + "]").click();
    await expect(page.locator(".study__title")).toBeInViewport({ ratio: 1 });
    const article = page.locator("#study-root");
    expect(
      await article.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await page.getByRole("button", { name: "Close project" }).click();
    await expect(page.locator(".desk-projects")).toBeVisible();
  }
  await page.locator("[data-app=contact]").click();
  await expect(page.locator("a.email")).toBeVisible();
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await expect(page.locator(".desk-projects")).toBeVisible();
});
