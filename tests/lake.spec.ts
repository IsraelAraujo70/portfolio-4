import { expect, test } from "@playwright/test";

test("sailing across the lake is also possible without taking the tour", async ({
  page,
}) => {
  await page.goto("/");
  const boat = page.getByRole("button", { name: /Meet Pingo/ });
  const scene = page.locator("#surface");
  await expect(boat).toBeVisible();
  const area = await scene.boundingBox();
  if (!area) throw Error("Missing lake");
  const target = { x: area.width * 0.22, y: area.height * 0.8 };
  await page.mouse.click(target.x, target.y);
  await expect
    .poll(async () => {
      const rect = await boat.boundingBox();
      return rect ? Math.abs(rect.x + rect.width / 2 - target.x) : Infinity;
    })
    .toBeLessThan(2);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("lake tour, handoff to the case, and return to the same stop", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Take a tour" }).click();
  await expect(
    page.getByRole("heading", { name: /Two refunds/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Next →/ }).click();
  await page.getByRole("button", { name: /See the project/ }).click();
  const modal = page.getByRole("dialog", { name: "Hail" });
  await expect(modal).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: /Both hands/ })).toBeVisible();
  await page.getByRole("button", { name: /Visit InsiderXL/ }).click();
  await expect(
    page.getByRole("heading", { name: /under a second/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Previous stop/ }).click();
  await expect(
    page.getByRole("heading", { name: /Two windows/ }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Take a tour" })).toBeFocused();
});

test("Pingo routes a Portuguese command and an English lighting request", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Meet Pingo/ }).click();
  const prompt = page.getByRole("combobox");
  await prompt.fill("me mostra um bug");
  await prompt.press("Enter");
  await expect(page.getByRole("dialog", { name: "Anabasis" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+k");
  await prompt.fill("make it night");
  await prompt.press("Enter");
  await expect(page.getByRole("slider")).toHaveValue("0");
  await expect(page.getByRole("dialog")).not.toBeVisible();
});

test("commands are bounded and can be cancelled", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open command menu" }).click();
  const prompt = page.getByRole("combobox");
  await prompt.fill("xyzunsupported");
  await prompt.press("Enter");
  await expect(page.getByText(/couldn’t find/)).toBeVisible();
  await prompt.fill("");
  await prompt.press("ArrowDown");
  await expect(page.getByRole("option", { selected: true })).toContainText(
    "double refund",
  );
  await prompt.press("Escape");
  await expect(
    page.getByRole("button", { name: "Open command menu" }),
  ).toBeFocused();
});

test("audio starts only on request and toggles off", async ({ page }) => {
  await page.goto("/");
  const sound = page.getByRole("button", { name: /Lake sounds/ });
  await expect(sound).toHaveAttribute("aria-pressed", "false");
  await sound.click();
  await expect(sound).toHaveAttribute("aria-pressed", "true");
  await sound.click();
  await expect(sound).toHaveAttribute("aria-pressed", "false");
});

test("the tour continues from inside a project and ends with a way to reach Israel", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Take a tour" }).click();
  await page.getByRole("button", { name: /See the project/ }).click();
  const guide = page.getByLabel("Pingo guide");
  await expect(page.getByRole("dialog", { name: "Anabasis" })).toBeVisible();
  await expect(guide).toContainText("Stop 1 of 4");
  await expect(guide.getByRole("button", { name: "Back" })).toBeHidden();
  for (const [next, opened, stop] of [
    ["Hail", "Hail", 2],
    ["Computer Use", "Computer Use", 3],
    ["InsiderXL", "InsiderXL", 4],
  ] as const) {
    await guide
      .getByRole("button", { name: "Next stop: " + next + " →" })
      .click();
    await expect(
      page.getByRole("dialog", { name: new RegExp(opened) }),
    ).toBeVisible();
    await expect(guide).toContainText("Stop " + stop + " of 4");
  }
  await guide.getByRole("button", { name: "Back" }).click();
  await expect(
    page.getByRole("dialog", { name: /Computer Use/ }),
  ).toBeVisible();
  await guide.getByRole("button", { name: "Next stop: InsiderXL →" }).click();
  await guide.getByRole("button", { name: "Finish tour ✓" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("button", { name: "Take a tour" })).toBeVisible();
  await expect(guide).toContainText("all four lakes");
  await guide.getByRole("button", { name: /Get in touch/ }).click();
  await expect(page).toHaveURL(/#contact$/);
  await expect(guide).toBeHidden();
});

test("each tour stop opens at the title even after scrolling the previous project", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("#tour").click();
  await page.locator("#itinerary .cta").click();
  const article = page.locator("#study-root");
  for (const [name, direction] of [
    ["Anabasis", ""],
    ["Hail", "next"],
    ["Computer Use", "next"],
    ["InsiderXL", "next"],
    ["Computer Use", "back"],
  ]) {
    if (direction) {
      await article.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      await expect
        .poll(() => article.evaluate((el) => el.scrollTop))
        .toBeGreaterThan(0);
      await page.locator("#pilot .go-" + direction).click();
    }
    const title = article.getByRole("heading", { name: new RegExp(name) });
    await expect(title).toBeInViewport({ ratio: 1 });
    await expect(article).toHaveJSProperty("scrollTop", 0);
  }
});

test("finishing the tour on the lake also ends with a way to reach Israel", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Take a tour" }).click();
  for (let n = 0; n < 3; n++) await page.locator("#itinerary #next").click();
  await page.locator("#itinerary #next").click();
  const guide = page.getByLabel("Pingo guide");
  await expect(guide).toContainText("all four lakes");
  await expect(
    guide.getByRole("button", { name: /Get in touch/ }),
  ).toBeVisible();
});
