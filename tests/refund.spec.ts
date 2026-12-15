import { expect, test } from "@playwright/test";

test("explores all check-then-act interleavings and exposes the $200 double refund", async ({
  page,
}) => {
  await page.goto("/#anabasis");
  await page.locator("details.deep summary").click();
  const dialog = page.getByRole("dialog", { name: "Anabasis" });
  const explorer = dialog.getByRole("region", {
    name: "Interactive refund race explorer",
  });

  const money = explorer.locator(".rf__money");
  await expect(money).toHaveText("$0");
  await explorer.getByRole("button", { name: "Explore all orders" }).click();

  await expect(explorer).toContainText("18 of 20 orders double-refund");
  await expect(explorer).toContainText("2 safe · 17 reachable states");
  await expect(money).toHaveText("$200");
  await expect(explorer).toContainText("Double refund · $100 lost");
  await expect(explorer).toContainText("4/6");

  const orders = explorer
    .getByRole("group", { name: "Explored interleavings" })
    .getByRole("button");
  await expect(orders).toHaveCount(20);

  await explorer.getByRole("button", { name: "← Prev" }).click();
  await expect(explorer).toContainText("3/6");
  await expect(explorer).not.toContainText("Double refund");
  await expect(money).toHaveText("$100");

  await explorer.getByRole("button", { name: "Next →" }).click();
  await expect(explorer).toContainText("4/6");
  await expect(money).toHaveText("$200");

  await explorer.getByRole("button", { name: /Order 1 of 20: safe/ }).click();
  await expect(explorer).toContainText("Order #1 · $100 safe");
  await expect(money).toHaveText("$100");
});

test("switching to atomic claim proves zero failures across all orders", async ({
  page,
}) => {
  await page.goto("/#anabasis");
  await page.locator("details.deep summary").click();
  const dialog = page.getByRole("dialog", { name: "Anabasis" });
  const explorer = dialog.getByRole("region", {
    name: "Interactive refund race explorer",
  });

  const money = explorer.locator(".rf__money");
  await explorer.getByRole("button", { name: "Explore all orders" }).click();
  await explorer.getByRole("button", { name: "Apply atomic fix →" }).click();

  const atomicTab = explorer.getByRole("tab", { name: "Atomic claim" });
  await expect(atomicTab).toHaveAttribute("aria-selected", "true");
  await expect(explorer).toContainText("0 of 4 orders fail");
  await expect(explorer).toContainText("4 safe · 8 reachable states");
  await expect(money).toHaveText("$100");
  await expect(explorer.locator(".rf__sub")).toHaveText("Order $100 · refunded");
  await expect(explorer).not.toContainText("Double refund");

  const orders = explorer
    .getByRole("group", { name: "Explored interleavings" })
    .getByRole("button");
  await expect(orders).toHaveCount(4);

  await atomicTab.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(
    explorer.getByRole("tab", { name: "Check-then-act" }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(money).toHaveText("$200");
});

test("remains legible with no horizontal overflow at 320px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/#anabasis");
  await page.locator("details.deep summary").click();
  const dialog = page.getByRole("dialog", { name: "Anabasis" });
  const explorer = dialog.getByRole("region", {
    name: "Interactive refund race explorer",
  });

  await explorer.getByRole("button", { name: "Explore all orders" }).click();
  await expect(explorer).toContainText("$200");
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );

  await explorer.getByRole("button", { name: "Apply atomic fix →" }).click();
  await expect(explorer).toContainText("0 of 4 orders fail");
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});
