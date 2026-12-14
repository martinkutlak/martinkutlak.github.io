function loadPreference(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function savePreference(key, value) {
  try { localStorage.setItem(key, value); } catch { /* Storage is optional. */ }
}

const systemTheme = matchMedia("(prefers-color-scheme: dark)");
let chosenTheme = loadPreference("singify-theme");

function updateTheme() {
  const dark = chosenTheme === "dark" || (chosenTheme !== "light" && systemTheme.matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  const button = document.getElementById("theme");
  if (button) button.setAttribute("aria-pressed", String(dark));
}

updateTheme();
systemTheme.addEventListener("change", updateTheme);
document.addEventListener("DOMContentLoaded", () => {
  updateTheme();
  document.getElementById("theme")?.addEventListener("click", () => {
    chosenTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    savePreference("singify-theme", chosenTheme);
    updateTheme();
  });
});
