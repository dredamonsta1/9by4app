// Light / dark mode (Story 68).
//
// The person picks System, Light or Dark; System follows the phone or
// browser. The choice is kept in localStorage, and the resolved theme is put
// on <html data-theme="..."> so index.css can swap the colour tokens.
//
// Off until the colour sweep is done: with VITE_LIGHT_MODE unset the site
// stays dark for everyone and the switch is hidden. index.html runs the same
// resolution before the first paint, so a light page never flashes dark.

export const THEME_KEY = "stanbox_theme";
export const THEME_CHOICES = ["system", "light", "dark"];

const META_COLOR = { light: "#F6F7F9", dark: "#0A1420" };

export const lightModeEnabled = () => import.meta.env.VITE_LIGHT_MODE === "true";

export function storedChoice(storage = globalThis.localStorage) {
  try {
    const value = storage?.getItem(THEME_KEY);
    return THEME_CHOICES.includes(value) ? value : "system";
  } catch {
    return "system";
  }
}

export function saveChoice(choice, storage = globalThis.localStorage) {
  try {
    if (choice === "system") storage?.removeItem(THEME_KEY);
    else storage?.setItem(THEME_KEY, choice);
  } catch {
    // Private mode or storage full: the choice lasts until the tab closes.
  }
}

export function resolveTheme(choice, prefersLight, enabled = lightModeEnabled()) {
  if (!enabled) return "dark";
  if (choice === "light" || choice === "dark") return choice;
  return prefersLight ? "light" : "dark";
}

export const nextChoice = (choice) =>
  THEME_CHOICES[(THEME_CHOICES.indexOf(choice) + 1) % THEME_CHOICES.length];

export function applyTheme(theme, doc = document) {
  doc.documentElement.dataset.theme = theme;
  doc.querySelector('meta[name="theme-color"]')?.setAttribute("content", META_COLOR[theme]);
}
