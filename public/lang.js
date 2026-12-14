// Runs before the page paints, so a Portuguese visitor never sees English flash
// first. The choice lives on <html lang>; src/i18n.ts reads it from there.
// Order: ?lang= (shareable links), then the visitor's last choice, then the browser.
(function () {
  var asked = new URLSearchParams(location.search).get("lang");
  var saved = null;
  try {
    saved = localStorage.getItem("lang");
  } catch (e) {}
  var lang = asked === "pt" || asked === "en" ? asked
    : saved === "pt" || saved === "en" ? saved
    : navigator.language.toLowerCase().indexOf("pt") === 0 ? "pt" : "en";
  if (lang === "pt") {
    document.documentElement.lang = "pt-BR";
    document.documentElement.classList.add("translating");
  }
})();
