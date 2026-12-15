// One language per page. public/lang.js picks it before the first paint and
// stores it on <html lang>; everything here reads that single decision.
export type Lang = "en" | "pt";
export const lang: Lang =
  document.documentElement.lang === "pt-BR" ? "pt" : "en";
export const pt = lang === "pt";
export const locale = pt ? "pt-BR" : "en-US";

// Every visible string is written as t("English", "Português").
export const t = (en: string, portuguese: string) => (pt ? portuguese : en);

// Static markup carries its Portuguese next to the English:
// data-pt replaces the element's HTML, data-pt-<attr> replaces that attribute.
if (pt)
  for (const el of document.querySelectorAll("*"))
    for (const { name, value } of Array.from(el.attributes)) {
      if (name === "data-pt") el.innerHTML = value;
      else if (name.startsWith("data-pt-"))
        el.setAttribute(name.slice(8), value);
    }
document.documentElement.classList.remove("translating");

export function switchLanguage() {
  const next: Lang = pt ? "en" : "pt";
  try {
    sessionStorage.setItem("scroll", String(scrollY));
    localStorage.setItem("lang", next);
  } catch {
    /* The URL still carries the choice for this visit. */
  }
  const url = new URL(location.href);
  url.searchParams.set("lang", next);
  location.replace(url);
}
