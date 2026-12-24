// index.html reads the same key before the page is drawn, so a dark page never flashes white.
const STORAGE_THEME_KEY = "eduflow-theme";

export function getTheme() {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

export function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(STORAGE_THEME_KEY, theme);
  } catch {
    // Without storage the theme lasts until the page is reloaded.
  }
}
