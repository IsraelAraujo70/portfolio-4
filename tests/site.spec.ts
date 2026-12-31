import { expect, test, type Page } from "@playwright/test";

const projects = ["refund", "divein", "agents", "latency", "monitor"];
const scene = (page: Page) => page.locator("body").getAttribute("data-scene");
async function visit(page: Page, path: string) {
  await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
}
const ask = async (page: Page, text: string) => {
  await page.fill("#ask", text);
  await page.press("#ask", "Enter");
};

for (const lang of ["en", "pt"])
  test(`fits the screen with no errors or outside requests in ${lang}`, async ({
    page,
    baseURL,
  }) => {
    const problems: string[] = [];
    page.on("pageerror", (e) => problems.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") problems.push(m.text());
    });
    page.on("request", (r) => {
      if (!r.url().startsWith(baseURL!)) problems.push(r.url());
    });
    await visit(page, "/?lang=" + lang);
    await expect(page.locator("html")).toHaveAttribute(
      "lang",
      lang === "pt" ? "pt-BR" : "en",
    );
    await expect(page.locator("h1")).toHaveText("Israel Araújo");
    for (const id of ["work", ...projects, "open-source", "experience"]) {
      await page.evaluate((to) => {
        document.getElementById(to)!.scrollIntoView();
      }, id);
      await expect.poll(() => scene(page)).toBe(id);
    }
    const spare = await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    expect(spare).toBeLessThanOrEqual(0);
    expect(problems).toEqual([]);
  });

test("the icon, the résumé and the sharing image are served", async ({
  request,
}) => {
  for (const [path, type] of [
    ["/favicon.ico", /icon/],
    ["/og.png", /png/],
    ["/israel-araujo.pdf", /pdf/],
  ] as const) {
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toMatch(type);
  }
});

test("one click refunds twice until looking and marking are one step", async ({
  page,
}) => {
  await visit(page, "/?lang=en#refund");
  const total = page.locator("#refund .total");
  await page.locator("#refund .run").click();
  await expect(total).toHaveText("$80");
  await page.locator("#refund .mode").click();
  await expect(total).toHaveText("$40");
});

test("the form waits for the visitor to save it", async ({ page }) => {
  await visit(page, "/?lang=en#divein");
  await expect(page.locator("#divein [name=stock-2]")).toHaveValue("$40");
  await page.locator("#divein .save").click();
  await expect(page.locator("#divein .state")).toHaveText(
    "Saved in this model",
  );
});

test("Pingo types without taking the visitor's focus, unless they share one cursor", async ({
  page,
}) => {
  await visit(page, "/?lang=en#agents");
  const mine = page.locator("#agents .yours");
  await mine.pressSequentially("hello/there");
  await expect(mine).toHaveValue("hello/there");
  await expect(mine).toBeFocused();
  await page.locator("#agents .mode").click();
  await mine.pressSequentially("x");
  await expect(page.locator("#agents .theirs")).toBeFocused();
});

test("the window moves by keyboard and each driver keeps its number", async ({
  page,
}) => {
  await visit(page, "/?lang=en#monitor");
  const on = page.locator("#monitor .load .on");
  await expect(on).toContainText("114%");
  const pane = page.locator("#monitor .window");
  const before = (await pane.boundingBox())!.x;
  await pane.focus();
  await page.keyboard.press("ArrowRight");
  expect((await pane.boundingBox())!.x).toBeGreaterThan(before);
  await page.locator("#monitor .mode").click();
  await expect(on).toContainText("8–11%");
});

test("Pingo answers without the AI and goes to the proof", async ({ page }) => {
  await visit(page, "/?lang=pt");
  await ask(page, "Quão rápido é um lance?");
  await expect.poll(() => scene(page)).toBe("latency");
  await expect(page.locator(".said .answer")).toContainText("0,69");
  await ask(page, "Como falo com ele?");
  await expect.poll(() => scene(page)).toBe("contact");
  await expect(page.locator("#contact .answer")).toContainText("@gmail.com");
});

test("with the AI on, he asks in the page language and waits before the second stop", async ({
  page,
}) => {
  let sent: { lang?: string; text?: string } = {};
  await page.route("**/api/pingo", async (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: { enabled: true } });
    sent = route.request().postDataJSON();
    return route.fulfill({
      json: {
        reply: "Comece pelo Anabasis.",
        steps: [
          { target: "refund", caption: "" },
          { target: "monitor", caption: "Depois, o driver." },
        ],
      },
    });
  });
  await visit(page, "/?lang=pt");
  await ask(page, "What should I see?");
  await expect.poll(() => scene(page)).toBe("refund");
  expect(sent).toMatchObject({ lang: "pt", text: "What should I see?" });
  await page.locator(".onward").click();
  await expect.poll(() => scene(page)).toBe("monitor");
  await expect(page.locator(".said .answer")).toHaveText("Depois, o driver.");
});

test("when the server is busy, the visitor still gets an answer", async ({
  page,
}) => {
  await page.route("**/api/pingo", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ json: { enabled: true } })
      : route.fulfill({ status: 502, json: { error: "unavailable" } }),
  );
  await visit(page, "/?lang=en");
  await ask(page, "What is DiveIn?");
  await expect.poll(() => scene(page)).toBe("divein");
  await expect(page.locator(".said .answer")).toContainText("Mac app");
});

test("old Hail links open DiveIn", async ({ page }) => {
  await visit(page, "/#hail");
  await expect.poll(() => scene(page)).toBe("divein");
});

test.describe("in motion", () => {
  test.use({ reducedMotion: "no-preference" } as object);
  test("nobody is left halfway, and his cursor finishes the auction when asked", async ({
    page,
  }) => {
    await visit(page, "/?lang=en");
    await page.evaluate(() => scrollTo(0, innerHeight * 0.4));
    await expect
      .poll(() => page.evaluate(() => scrollY / innerHeight), { timeout: 9000 })
      .toBeGreaterThan(0.99);
    await ask(page, "How fast is a bid?");
    await expect(page.locator("#latency .lane.done")).toHaveCount(2, {
      timeout: 15000,
    });
  });
});
