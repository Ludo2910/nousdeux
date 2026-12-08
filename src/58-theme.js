/* ------------------------------------------------------------------ */
/* Thème : automatique / clair / sombre                                */
/* ------------------------------------------------------------------ */
const THEME_KEY = "nousdeux-theme";
function applyTheme(t = store.get(THEME_KEY, "auto")) {
  const root = document.documentElement;
  if (t === "light" || t === "dark") root.setAttribute("data-nd-theme", t); else root.removeAttribute("data-nd-theme");
  const dark = t === "dark" || (t !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#12131a" : "#4f7cff");
}
applyTheme();
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => applyTheme());

