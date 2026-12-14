import { expect, test } from "@playwright/test";
test("local identity and interactive landscape", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Israel Araújo",
  );
  await expect(page.locator("time")).toHaveText(/^\d\d:\d\d$/);
  await expect(page.locator("header")).toContainText("Ouro Fino");
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const lake = page.locator("#lake");
  const initial = await lake.screenshot();
  await page.getByRole("slider").press("Home");
  await expect
    .poll(async () => initial.equals(await lake.screenshot()))
    .toBe(false);
});
test("project navigation works with keyboard and restores focus", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Explore my work").click();
  await expect(page).toHaveURL(/#work$/);
  for (const name of ["Anabasis", "Hail", "Computer Use", "InsiderXL"]) {
    const button = page.getByRole("button", { name: new RegExp(name) });
    await button.press("Enter");
    const dialog = page.getByRole("dialog", { name });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator("article")).not.toBeEmpty();
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await page.keyboard.press("Escape");
    await expect(button).toBeFocused();
  }
});
test("direct project links open on a fresh visit", async ({ page }) => {
  await page.goto("/#hail");
  await expect(page.getByRole("dialog", { name: "Hail" })).toBeVisible();
  await page.getByRole("button", { name: "Close project" }).click();
  await expect(page).toHaveURL(/#work$/);
  await expect(page.locator("#work")).toBeInViewport();
});
test("the refund example distinguishes a race from an atomic claim", async ({
  page,
}) => {
  await page.goto("/#anabasis");
  await page.locator("details.deep summary").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Explore all orders" }).click();
  await expect(
    dialog.locator(".deep").getByText("$200", { exact: true }),
  ).toBeVisible();
  await expect(dialog).toContainText("Double refund");
  await dialog.getByRole("button", { name: /Apply atomic fix/ }).click();
  await expect(
    dialog.getByRole("paragraph").filter({ hasText: /^\$100$/ }),
  ).toBeVisible();
  await expect(dialog).toContainText("0 of 4 orders fail");
  await expect(dialog).not.toContainText("Double refund");
});
for (const [study, tab, evidence] of [
  ["hail", "Local GGUF", "GGUF"],
  ["agents", "Sonnet 5.5", "75% → 100%"],
  ["auction", "Compute & Timers", "-54% compute"],
]) {
  test(`${study} switches to ${tab}`, async ({ page }) => {
    await page.goto("/#" + study);
    await page.locator("details.deep summary").click();
    const dialog = page.getByRole("dialog");
    const option = dialog.getByRole("tab", { name: new RegExp(tab) });
    await option.click();
    await expect(option).toHaveAttribute("aria-selected", "true");
    await expect(dialog).toContainText(evidence);
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
  });
}
test("a project shows what it does in three steps, before any technical text", async ({
  page,
}) => {
  await page.goto("/#anabasis");
  const showcase = page.locator(".showcase");
  const scene = showcase.locator(".show-stage");
  await showcase.getByRole("button", { name: /The bug/ }).click();
  await expect(scene).toContainText("$200");
  await expect(scene).toContainText("Paid twice");
  await showcase.getByRole("button", { name: /The search/ }).click();
  await expect(scene).toContainText("18 / 20");
  await showcase.getByRole("button", { name: /The fix/ }).click();
  await expect(scene).toContainText("$100");
  await expect(scene).toContainText("Paid once");
  await expect(showcase.locator(".beat-caption")).toHaveText(
    "Claim the order before paying. The second job stops.",
  );
  await expect(page.locator("details.deep .rf__money")).toBeHidden();
});
