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
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /Step 4 · Worker B/ }).click();
  await expect(dialog).toContainText("DOUBLE REFUND");
  await dialog.getByRole("tab", { name: /Fixed/ }).click();
  await dialog.getByRole("button", { name: /Step 4 · Verified/ }).click();
  await expect(dialog).toContainText("VERIFIED NoDoubleRefund");
  await expect(dialog).not.toContainText("DOUBLE REFUND");
});
for (const [study, tab, evidence] of [
  ["hail", "Local GGUF", "GGUF"],
  ["agents", "Sonnet 5.5", "75% → 100%"],
  ["auction", "Compute & Timers", "-54% compute"],
]) {
  test(`${study} switches to ${tab}`, async ({ page }) => {
    await page.goto("/#" + study);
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
