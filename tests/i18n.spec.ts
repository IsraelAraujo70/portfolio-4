import { expect, test, type Page } from "@playwright/test";

// Visible text in English outside places marked lang="en" (voice commands
// that Hail parses in English, code). Common English words never appear in
// Portuguese prose, so any hit is a string someone forgot to translate.
async function strayEnglish(page: Page, root: string) {
  return page.locator(root).evaluate((host) => {
    const english =
      /(?<!\p{L})(the|and|you|your|with|this|that|from|of|is|are|to|in)(?!\p{L})/iu;
    const hits = new Set<string>();
    const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement!;
      if (parent.closest('[lang="en"],script,style,svg,pre,code')) continue;
      if (!parent.checkVisibility()) continue;
      const text = node.textContent!.trim();
      if (english.test(text)) hits.add(text);
    }
    for (const el of host.querySelectorAll<HTMLElement>(
      "[aria-label],[title],[placeholder]",
    ))
      for (const name of ["aria-label", "title", "placeholder"]) {
        const value = el.getAttribute(name);
        if (value && english.test(value) && !el.closest('[lang="en"]'))
          hits.add(name + ": " + value);
      }
    return [...hits];
  });
}

test("a Portuguese page has no English left, on the lake and inside every project", async ({
  page,
}) => {
  await page.route("**/api/pingo", (r) =>
    r.fulfill({ json: { enabled: true } }),
  );
  await page.goto("/?lang=pt");
  await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
  await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText(
    "Projetos selecionados",
  );
  expect(await strayEnglish(page, "body")).toEqual([]);
  // The longer Portuguese nav still leaves the language switch fully on screen.
  await expect(page.locator("#top nav .lang")).toBeInViewport({ ratio: 1 });
  for (const id of ["anabasis", "hail", "agents", "auction"]) {
    await page.goto("/?lang=pt#" + id);
    const dialog = page.locator("#project[open]");
    await expect(dialog).toBeVisible();
    const ask = page.locator("#project .ask-here");
    if (await ask.isVisible()) await ask.click();
    await expect(page.locator("#pilot .narration")).not.toBeEmpty();
    expect([id, ...(await strayEnglish(page, "#project"))]).toEqual([id]);
    expect(await strayEnglish(page, "#pilot")).toEqual([]);
  }
  for (const view of ["desktop", "iphone"]) {
    await page.goto("/?lang=pt&view=" + view);
    expect([view, ...(await strayEnglish(page, "body"))]).toEqual([view]);
  }
});

test.describe("with a Portuguese browser", () => {
  test.use({ locale: "pt-BR" });

  test("the page follows the browser, and the visitor's choice sticks", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
    await page.getByRole("button", { name: "View in English" }).click();
    await expect(page).toHaveURL(/lang=en/);
    await expect(
      page.getByRole("heading", { name: "Selected work" }),
    ).toBeVisible();
    await expect(page.locator("#top nav .lang")).toBeInViewport({ ratio: 1 });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page.getByRole("button", { name: "Ver em português" }).click();
    await expect(
      page.getByRole("heading", { name: "Projetos selecionados" }),
    ).toBeVisible();
  });

  test("Pingo is asked to answer in the page language, even for a question typed in English", async ({
    page,
  }) => {
    const asked: { lang: string; text: string }[] = [];
    await page.route("**/api/pingo", (route) => {
      if (route.request().method() === "GET")
        return route.fulfill({ json: { enabled: true } });
      asked.push(route.request().postDataJSON());
      return route.fulfill({
        json: {
          reply: "O Hail preenche o estoque pela voz.",
          steps: [],
          cards: [],
        },
      });
    });
    await page.goto("/#hail");
    if (await page.locator("#project .ask-here").isVisible())
      await page.locator("#project .ask-here").click();
    const field = page.getByRole("textbox", {
      name: "Faça uma pergunta ao Pingo",
    });
    await field.fill("How does it work?");
    await field.press("Enter");
    await expect(page.locator("#pilot .narration")).toHaveText(
      "O Hail preenche o estoque pela voz.",
    );
    expect(asked).toEqual([
      expect.objectContaining({ lang: "pt", text: "How does it work?" }),
    ]);
  });
});
