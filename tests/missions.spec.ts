import { test, expect, type Page } from "@playwright/test";

async function play(page: Page, id: string) {
  await page.goto("/#" + id);
  const quest = page.locator(".quest");
  await expect(quest).toContainText("0 / 4 stamps");
  // The project comes first; the challenge waits at the end until asked for.
  await expect(page.locator(".showcase .numbers")).toBeVisible();
  await expect(quest.locator(".activity")).toBeHidden();
  await quest.getByRole("button", { name: "Start the challenge →" }).click();
  return quest;
}

test("drive both workers, try a failed fix and prove one payment", async ({
  page,
}) => {
  const quest = await play(page, "anabasis");
  const step = async (moves: string) => {
    for (const worker of moves)
      await quest.locator("[data-worker=" + worker + "]").click();
  };
  await step("AAAB");
  await expect(quest).toContainText("Only one refund");
  await expect(quest.locator(".reward")).toBeHidden();
  await quest.getByText("Start over").click();
  await step("ABAB");
  await expect(quest.locator(".payout strong")).toHaveText("$200");
  await quest.getByText("Wait before paying").click();
  await expect(quest).toContainText("Both workers can still pass");
  await quest.getByText("Reserve before paying").click();
  await step("BAB");
  await expect(quest.locator(".payout strong")).toHaveText("$100");
  await expect(quest.locator(".reward")).toContainText("stamp earned");
  await quest.getByText("Next project: Hail →").click();
  await expect(page).toHaveURL(/#hail$/);
  await page.reload();
  await expect(quest).toContainText("1 / 4 stamps");
});

test("the voice parser checks each edited order before issuing a stamp", async ({
  page,
}) => {
  const quest = await play(page, "hail");
  const check = quest.locator(".check-entry");
  await check.click();
  await expect(quest).toContainText("more than one meaning");
  await quest.getByText("42 copies", { exact: true }).click();
  await check.click();
  await expect(quest).toContainText("Check the issue");
  await quest.getByText("Issue 42", { exact: true }).click();
  await quest.getByText("3 copies", { exact: true }).click();
  await check.click();
  await expect(quest).toContainText("Night Lantern #12");
  await quest.getByText("Wait make it 12").click();
  await check.click();
  await expect(quest.locator(".reward")).toBeHidden();
  await quest
    .getByRole("textbox")
    .fill("Night Lantern, issue twelve, near mint, two copies");
  await check.click();
  await expect(quest).toContainText("Hail stamp earned");
});

test("the task queue requires correct targeting without stealing focus", async ({
  page,
}) => {
  const quest = await play(page, "agents");
  const dispatch = async (key: string) =>
    quest.locator("button[data-step=" + key + "]").click();
  await quest.locator("[data-choice=queue]").click();
  await quest.locator("[data-choice=foreground]").click();
  await dispatch("priority");
  await expect(quest).toContainText("Focus lost");
  await quest.locator("[data-act=retry]").click();
  await quest.locator("[data-choice=queue]").click();
  await quest.locator("[data-choice=background]").click();
  await dispatch("priority");
  await dispatch("ax");
  await dispatch("approve");
  await expect(quest.locator(".reward")).toBeHidden();
  await quest.locator("[data-act=verify]").click();
  await expect(quest).toContainText("Computer Use stamp earned");
});

test("bids need both low latency and preserved ordering", async ({ page }) => {
  const quest = await play(page, "auction");
  const bid = quest.locator('[data-delta="25"]');
  await quest.getByRole("slider").fill("200");
  await bid.click();
  await quest.locator("[data-choice=parallel]").click();
  await quest.locator("[data-choice=per-bidder]").click();
  await bid.click();
  await expect(quest.locator(".reward")).toBeHidden();
  await quest.locator("[data-choice=bids]").click();
  await bid.click();
  await expect(quest).toContainText("InsiderXL stamp earned");
});

test("tour navigation alone never plays or awards a mission", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("#tour").click();
  await page.locator("#itinerary .cta").click();
  await expect(page.locator(".quest .start")).toHaveText(
    "Start the challenge →",
  );
  await expect(page.locator(".payout")).toHaveCount(0);
  await expect(page.locator(".rf__money")).toHaveText("$0");
  await page.locator(".go-next").click();
  await expect(page.locator(".dc__input").first()).toHaveValue("");
  for (let n = 0; n < 2; n++) await page.locator(".go-next").click();
  await expect(page.locator(".quest")).toContainText("0 / 4 stamps");
});

test.describe("four-lake circuit", () => {
  test.use({ reducedMotion: "no-preference" });
  test("earn a postcard by solving every challenge across views", async ({
    page,
  }) => {
    await page.goto("/?view=desktop");
    await page.locator(".desk-projects .play-challenges").click();
    const quest = page.locator(".quest");
    const next = async () => {
      await quest.locator(".reward button").click();
      await expect(page.locator(".study__title")).toBeInViewport({ ratio: 1 });
      await quest.locator(".start").click();
    };
    for (const move of "ABAB")
      await quest.locator("[data-worker=" + move + "]").click();
    await quest.getByText("Reserve before paying").click();
    for (const move of "ABA")
      await quest.locator("[data-worker=" + move + "]").click();
    await next();
    await page.locator("#top [data-view=iphone]").click();
    for (const word of ["Issue 42", "3 copies"])
      await quest.getByText(word, { exact: true }).click();
    await quest.locator(".check-entry").click();
    await quest.getByText("Issue 12", { exact: true }).click();
    await quest.locator(".check-entry").click();
    await next();
    for (const choice of ["queue", "background"])
      await quest.locator("[data-choice=" + choice + "]").click();
    for (const step of ["priority", "ax", "approve"])
      await quest.locator("button[data-step=" + step + "]").click();
    await quest.locator("[data-act=verify]").click();
    await next();
    await page.locator("#top [data-view=lake]").click();
    await quest.getByRole("slider").fill("200");
    const bid = quest.locator('[data-delta="25"]');
    await bid.click();
    for (const choice of ["bids", "per-bidder"])
      await quest.locator("[data-choice=" + choice + "]").click();
    await bid.click();
    await expect(quest.locator(".reward")).toContainText(
      "All four stamps collected",
    );
    await quest.locator(".reward button").click();
    await page.reload();
    await expect(page.locator(".passport")).toContainText("4 / 4 stamps");
    const download = page.waitForEvent("download");
    await page.locator(".passport .play-challenges").click();
    const card = await download;
    expect(card.suggestedFilename()).toBe("ouro-fino.png");
    await card.saveAs(test.info().outputPath("postcard.png"));
  });
});

test("every project is shown before its challenge, and the game waits to be asked for", async ({
  page,
}) => {
  await page.goto("/");
  // On the home page the list of projects comes before the invitation to play.
  expect(
    await page.evaluate(
      () =>
        document
          .querySelector(".projects")!
          .compareDocumentPosition(document.querySelector(".passport")!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ),
  ).toBeTruthy();
  for (const id of ["anabasis", "hail", "agents", "auction"]) {
    await page.goto("/#" + id);
    // What it does, shown before anything to read or play.
    const showcase = page.locator("#project .showcase");
    await expect(showcase.locator(".beats button")).toHaveCount(3);
    await expect(showcase.locator(".numbers > div")).toHaveCount(3);
    await expect(showcase).toBeInViewport();
    await expect(page.locator("#project details.deep")).not.toHaveAttribute(
      "open",
    );
    const quest = page.locator("#project .quest");
    await expect(quest).not.toBeInViewport();
    await expect(quest.locator(".activity")).toBeHidden();
    expect(
      await page
        .locator("#project .study__body > *")
        .last()
        .getAttribute("class"),
    ).toBe("next-project");
  }
});
