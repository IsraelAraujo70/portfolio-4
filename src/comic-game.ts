import { parseUtterance } from "./dictation";

const shipments = [
  {
    series: "Solar Drift",
    issue: "42",
    grade: "8.5",
    copies: "3",
    heard: "Solar Drift, 42, grade 8.5",
    choices: ["42 copies", "Issue 3", "3 copies", "Issue 42"],
  },
  {
    series: "Night Lantern",
    issue: "12",
    grade: "9.4",
    copies: "2",
    heard: "Night Lantern, issue seven, near mint, two copies",
    choices: ["Wait make it 12", "Issue 12", "12 copies", "Grade 7.0"],
  },
];

export function mountComicGame(host: HTMLElement) {
  host.classList.add("exercise", "comic-game");
  host.innerHTML = `
    <div class="exercise-line"><b class="phase"></b><button class="reset-game">Start over</button></div>
    <div class="packing"><div class="cover"><b></b><span></span></div><div><small>Inventory slip</small><strong></strong><p></p></div></div>
    <p class="goal"></p>
    <label>Voice transcript<input type="text" maxlength="180" spellcheck="false"></label>
    <div class="words"></div>
    <div class="fields"></div>
    <p role="status" class="outcome"></p>
    <div class="exercise-line"><button class="hint">Pingo’s hint</button><button class="check-entry">Check entry →</button></div>`;
  const find = (s: string) => host.querySelector<HTMLElement>(s)!;
  const input = host.querySelector("input")!;
  const check = host.querySelector<HTMLButtonElement>(".check-entry")!;
  let round = 0;
  const output = find(".outcome");
  function inspect() {
    const plan = parseUtterance(input.value);
    const values: Partial<Record<string, string>> = {};
    for (const a of plan.actions) values[a.field] = a.value;
    const entry = shipments[round];
    const fields = ["series", "issue", "grade", "copies"] as const;
    const mistake = fields.find((key) => values[key] !== entry[key]);
    find(".fields").replaceChildren(
      ...fields.map((key) => {
        const cell = document.createElement("div");
        cell.textContent = key;
        const value = document.createElement("strong");
        value.textContent = values[key] ?? "—";
        cell.append(value);
        cell.dataset.correct = String(values[key] === entry[key]);
        return cell;
      }),
    );
    return plan.ambiguities.length
      ? "One phrase still has more than one meaning. Label the number."
      : mistake
        ? "Check the " +
          mistake +
          " against the slip. Try changing the transcript."
        : "";
  }
  function load() {
    const entry = shipments[round];
    host.dataset.round = String(round);
    find(".phase").textContent = round
      ? "02 / 02 · Self-correction"
      : "01 / 02 · Ambiguous numbers";
    find(".packing strong").textContent = entry.series + " #" + entry.issue;
    find(".packing p").textContent =
      "Grade " + entry.grade + " · " + entry.copies + " copies";
    find(".cover b").textContent = entry.series;
    find(".cover span").textContent = "#" + entry.issue;
    find(".goal").textContent = round
      ? "The speaker changed the issue number. Correct the transcript without changing the quantity."
      : "Match the inventory slip. Tap phrases or edit the transcript to tell Hail what the numbers mean.";
    input.value = entry.heard;
    find(".words").replaceChildren(
      ...entry.choices.map((word) => {
        const button = document.createElement("button");
        button.textContent = word;
        button.onclick = () => {
          if (!round) input.value = input.value.replace(/, 42(?=,|$)/, "");
          input.value += ", " + word;
          input.dispatchEvent(new Event("input"));
        };
        return button;
      }),
    );
    input.disabled = false;
    find(".words").hidden = false;
    check.hidden = false;
    find(".hint").hidden = false;
    output.textContent = inspect();
  }
  input.oninput = () => {
    inspect();
    output.textContent = "Compare the fields, then check your entry.";
  };
  input.onkeydown = (e) => {
    if (e.key === "Enter") check.click();
  };
  find(".reset-game").onclick = () => {
    round = 0;
    load();
  };
  find(".hint").onclick = () =>
    (output.textContent = round
      ? "The most recent explicit issue number replaces the previous one. A bare correction applies to the last field."
      : "The # on a comic means issue. “Copies” describes how many physical books you have.");
  check.onclick = () => {
    const problem = inspect();
    if (problem) {
      output.textContent = problem;
      return;
    }
    if (!round) {
      round++;
      load();
      output.textContent =
        "First book saved. Check the issue on the second slip.";
      return;
    }
    output.textContent =
      "Both books match. An explicit field name kept the correction out of the wrong column.";
    input.disabled = true;
    find(".words").hidden = true;
    check.hidden = true;
    find(".hint").hidden = true;
    host.dispatchEvent(new Event("solved", { bubbles: true }));
  };
  load();
}
