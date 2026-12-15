import { parseUtterance } from "./dictation";
import { t } from "./i18n";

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

// Internal keys stay English (they are compared with the parser's fields);
// only the label shown to the visitor is translated.
const fieldLabel = {
  series: t("series", "série"),
  issue: t("issue", "edição"),
  grade: t("grade", "nota"),
  copies: t("copies", "cópias"),
} as const;

export function mountComicGame(host: HTMLElement) {
  host.classList.add("exercise", "comic-game");
  host.innerHTML = `
    <div class="exercise-line"><b class="phase"></b><button class="reset-game">${t("Start over", "Recomeçar")}</button></div>
    <div class="packing"><div class="cover"><b></b><span></span></div><div><small>${t("Inventory slip", "Ficha de estoque")}</small><strong></strong><p></p></div></div>
    <p class="goal"></p>
    <label>${t("Voice transcript", "Transcrição de voz (em inglês)")}<input type="text" maxlength="180" spellcheck="false"></label>
    <div class="words"></div>
    <div class="fields"></div>
    <p role="status" class="outcome"></p>
    <div class="exercise-line"><button class="hint">${t("Pingo’s hint", "Dica do Pingo")}</button><button class="check-entry">${t("Check entry →", "Conferir registro →")}</button></div>`;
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
        cell.textContent = fieldLabel[key];
        const value = document.createElement("strong");
        value.textContent =
          (key === "grade"
            ? values[key] && t(values[key], values[key].replace(".", ","))
            : values[key]) ?? "—";
        cell.append(value);
        cell.dataset.correct = String(values[key] === entry[key]);
        return cell;
      }),
    );
    return plan.ambiguities.length
      ? t(
          "One phrase still has more than one meaning. Label the number.",
          "Uma frase ainda tem mais de um significado. Diga a que o número se refere.",
        )
      : mistake
        ? t(
            `Check the ${fieldLabel[mistake]} against the slip. Try changing the transcript.`,
            `Confira o campo ${fieldLabel[mistake]} na ficha. Tente alterar a transcrição.`,
          )
        : "";
  }
  function load() {
    const entry = shipments[round];
    host.dataset.round = String(round);
    find(".phase").textContent = round
      ? t("02 / 02 · Self-correction", "02 / 02 · Autocorreção")
      : t("01 / 02 · Ambiguous numbers", "01 / 02 · Números ambíguos");
    find(".packing strong").textContent = entry.series + " #" + entry.issue;
    find(".packing p").textContent = t(
      "Grade " + entry.grade + " · " + entry.copies + " copies",
      "Nota " +
        entry.grade.replace(".", ",") +
        " · " +
        entry.copies +
        " cópias",
    );
    find(".cover b").textContent = entry.series;
    find(".cover span").textContent = "#" + entry.issue;
    find(".goal").textContent = round
      ? t(
          "The speaker changed the issue number. Correct the transcript without changing the quantity.",
          "Quem falou mudou o número da edição. Corrija a transcrição sem alterar a quantidade.",
        )
      : t(
          "Match the inventory slip. Tap phrases or edit the transcript to tell Hail what the numbers mean.",
          "Faça bater com a ficha de estoque. Toque nas frases ou edite a transcrição para dizer ao Hail o que cada número significa.",
        );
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
    output.textContent = t(
      "Compare the fields, then check your entry.",
      "Compare os campos e depois confira seu registro.",
    );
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
      ? t(
          "The most recent explicit issue number replaces the previous one. A bare correction applies to the last field.",
          "O número de edição dito de forma explícita mais recente substitui o anterior. Uma correção sem rótulo vale para o último campo.",
        )
      : t(
          "The # on a comic means issue. “Copies” describes how many physical books you have.",
          "O # em um gibi significa edição. “Cópias” indica quantos exemplares físicos você tem.",
        ));
  check.onclick = () => {
    const problem = inspect();
    if (problem) {
      output.textContent = problem;
      return;
    }
    if (!round) {
      round++;
      load();
      output.textContent = t(
        "First book saved. Check the issue on the second slip.",
        "Primeiro gibi salvo. Confira a edição na segunda ficha.",
      );
      return;
    }
    output.textContent = t(
      "Both books match. An explicit field name kept the correction out of the wrong column.",
      "Os dois gibis batem. Dizer o nome do campo explicitamente impediu que a correção caísse na coluna errada.",
    );
    input.disabled = true;
    find(".words").hidden = true;
    check.hidden = true;
    find(".hint").hidden = true;
    host.dispatchEvent(new Event("solved", { bubbles: true }));
  };
  load();
}
