import { expect, test, type Page } from "@playwright/test";

// Captured from a real DeepSeek reply through /api/pingo.
const plan = {
  reply:
    "O reembolso cai duas vezes quando dois workers leem o mesmo pedido como “ainda não reembolsado” antes de qualquer um gravar a reserva. Aí os dois creditam.",
  steps: [
    {
      target: "refund",
      caption:
        "Rode a corrida ilustrativa com dois workers e veja o trace que paga $200.",
    },
    {
      target: "fix",
      caption:
        "Agora a reserva atômica: o primeiro worker reivindica o pedido antes de creditar, e o outro sai.",
    },
  ],
  cards: [
    {
      title: "Mexa no valor",
      blocks: [
        {
          kind: "p",
          text: "O pedido vale $100. Arraste para mudar e veja quanto sai em dobro quando os dois workers passam pela checagem juntos.",
        },
        { kind: "range", label: "Valor do pedido ($)", value: 100, factor: 2 },
      ],
    },
    {
      title: "Por que acontece",
      blocks: [
        {
          kind: "ol",
          items: [
            "Worker A lê: reembolso pendente",
            "Worker B lê: reembolso pendente",
            "A credita $100",
            "B credita $100",
          ],
        },
      ],
    },
    {
      title: "Ordens de execução",
      blocks: [
        { kind: "figure", plot: "bid" },
        { kind: "button", label: "Ver a reserva atômica", target: "fix" },
      ],
    },
  ],
};

async function askPingo(page: Page) {
  await page.route("**/api/pingo", (route) =>
    route.fulfill({
      json: route.request().method() === "GET" ? { enabled: true } : plan,
    }),
  );
  await page.goto("/");
  await expect(page.locator("body")).toHaveClass(/online/);
  await page.getByRole("button", { name: "Open command menu" }).click();
  const prompt = page.getByRole("combobox");
  await prompt.fill("por que o reembolso caiu duas vezes?");
  await prompt.press("Enter");
  await expect(page.getByRole("dialog", { name: "Anabasis" })).toBeVisible();
}

// The scoreboard must stay readable above the guide, whatever the guide holds.
async function expectScoreboardClear(page: Page) {
  const guide = page.getByLabel("Pingo guide");
  const score = page.locator(".rf__readout");
  await expect(score).toBeInViewport({ ratio: 1 });
  await expect
    .poll(async () => {
      const a = await score.boundingBox();
      const b = await guide.boundingBox();
      if (!a || !b) return false;
      const apart = a.y + a.height <= b.y || b.y + b.height <= a.y;
      const beside = a.x + a.width <= b.x || b.x + b.width <= a.x;
      return apart || beside;
    })
    .toBe(true);
}

test("Pingo answers with cards, runs the demo and follows a card button", async ({
  page,
}) => {
  await askPingo(page);
  const guide = page.getByLabel("Pingo guide");
  await expect(guide.locator(".narration")).toContainText("cai duas vezes");
  await expect(page.locator(".rf__readout")).toContainText("200");
  await expectScoreboardClear(page);

  const amount = guide.getByRole("slider", { name: "Valor do pedido ($)" });
  await amount.fill("150");
  await expect(guide.locator("output")).toHaveText("150 × 2 = 300");

  await guide.getByRole("button", { name: /Ordens de execução/ }).click();
  await expect(guide.locator(".plot-row b")).toHaveText(["21.60s", "0.69s"]);
  await guide.getByRole("button", { name: /Ver a reserva atômica/ }).click();
  await expect(page.locator("[data-mode=atomic]")).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(guide.locator(".narration")).toContainText("reserva atômica");
  await expectScoreboardClear(page);

  await guide.getByRole("button", { name: "Dismiss guide" }).click();
  await expect(guide).toBeHidden();
  await expect(page.getByRole("dialog", { name: "Anabasis" })).toBeVisible();
});

for (const width of [320, 390, 760]) {
  test(`cards never hide the scoreboard after narrowing to ${width}px`, async ({
    page,
  }) => {
    // Narrowing after the answer is what used to push the scoreboard away.
    await askPingo(page);
    await page.setViewportSize({ width, height: 640 });
    await expectScoreboardClear(page);
    const guide = page.getByLabel("Pingo guide");
    for (const title of ["Por que acontece", "Ordens de execução"]) {
      await guide.getByRole("button", { name: new RegExp(title) }).click();
      await expectScoreboardClear(page);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}

test("inside a project the conversation happens beside the demo, never in a menu over it", async ({
  page,
}) => {
  const questions: string[] = [];
  await page.route("**/api/pingo", (route) => {
    const request = route.request();
    if (request.method() === "POST")
      questions.push(request.postDataJSON().text);
    return route.fulfill({
      json:
        request.method() === "GET"
          ? { enabled: true }
          : {
              reply: "Hail fills the form while you hold the book.",
              steps: [],
              cards: [],
            },
    });
  });
  await page.goto("/#hail");
  await expect(page.locator("body")).toHaveClass(/online/);
  const guide = page.getByLabel("Pingo guide");
  const invite = page.getByRole("button", { name: "Ask Pingo", exact: true });
  // On a wide screen the guide is already waiting; on a phone it is one tap away.
  if (await invite.isVisible()) await invite.click();
  await expect(guide).toContainText("This is Hail");
  await expect(page.getByRole("dialog", { name: /Pingo/ })).toBeHidden();
  await expect(page.getByText(/DeepSeek/)).toHaveCount(0);

  await guide.getByRole("button", { name: "Explain it simply" }).click();
  await expect(guide.locator(".asked")).toHaveText("Explain it simply");
  await expect(guide.locator(".narration")).toContainText("hold the book");
  await expect(
    guide.getByRole("button", { name: "Explain it simply" }),
  ).toHaveCount(0);

  const field = guide.getByRole("textbox", { name: "Ask Pingo a question" });
  await field.fill("is it open source?");
  await field.press("Enter");
  await expect(guide.locator(".asked")).toHaveText("is it open source?");
  await expect(field).toHaveValue("");
  // Asking from the keyboard keeps the keyboard in the conversation.
  await expect(field).toBeFocused();
  expect(questions).toEqual(["Explain it simply", "is it open source?"]);

  await page.keyboard.press("Control+k");
  await expect(field).toBeFocused();
  await expect(page.getByRole("dialog", { name: "Hail" })).toBeVisible();
});

test("Continue and Back start at the title even for two steps in the same project", async ({
  page,
}) => {
  await askPingo(page);
  const article = page.locator("#study-root");
  for (const direction of ["next", "back"]) {
    await article.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await page.locator("#pilot .go-" + direction).click();
    await expect(
      article.getByRole("heading", { name: "Anabasis" }),
    ).toBeInViewport({ ratio: 1 });
    await expect(article).toHaveJSProperty("scrollTop", 0);
  }
});

test("Stop cancels a slow answer but keeps the conversation open", async ({
  page,
}) => {
  await page.route("**/api/pingo", async (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: { enabled: true } });
    await new Promise((resolve) => setTimeout(resolve, 4000));
    return route.fulfill({ json: plan }).catch(() => {});
  });
  await page.goto("/#hail");
  await expect(page.locator("body")).toHaveClass(/online/);
  const ask = page.locator("#project .ask-here");
  if (await ask.isVisible()) await ask.click();
  const field = page.getByRole("textbox", { name: "Ask Pingo a question" });
  await field.fill("How does it work?");
  await field.press("Enter");
  await page.locator("#pilot .stop-run").click();
  await expect(page.locator("#pilot")).toBeVisible();
  await expect(page.locator("#pilot .narration")).toContainText("Stopped");
  await expect(field).toBeFocused();
});

test("closing the guide hands keyboard focus back to the project", async ({
  page,
}) => {
  await page.route("**/api/pingo", (route) =>
    route.fulfill({ json: { enabled: true } }),
  );
  await page.goto("/#hail");
  await expect(page.locator("body")).toHaveClass(/online/);
  const ask = page.locator("#project .ask-here");
  if (await ask.isVisible()) await ask.click();
  await page.getByRole("textbox", { name: "Ask Pingo a question" }).focus();
  await page.keyboard.press("Escape");
  await expect(page.locator("#pilot")).toBeHidden();
  await expect(page.getByRole("dialog", { name: "Hail" })).toBeVisible();
  await expect(ask).toBeFocused();
});
