/**
 * Light/dark theme handling (D-023, playbook §4).
 *
 * The visitor's choice ("light", "dark" or "system") is saved in
 * localStorage. `data-theme` on <html> holds the resolved theme, and the
 * CSS tokens in globals.css switch on it.
 */

export type ThemeChoice = "light" | "dark" | "system";

export const THEME_KEY = "photosathi.theme";

/**
 * Inline script for <head>: applies the saved theme before first paint.
 * Kept tiny and dependency-free because it runs before React.
 */
export const THEME_SCRIPT = `(function(){try{var c=localStorage.getItem("${THEME_KEY}")||"system";var d=c==="dark"||(c==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light"}catch(e){document.documentElement.dataset.theme="light"}})();`;

/** Read the saved choice; "system" if nothing is saved or storage is blocked. */
export function readThemeChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === "light" || saved === "dark" ? saved : "system";
  } catch {
    return "system";
  }
}

/** Save a choice and apply it to the page straight away. */
export function applyThemeChoice(choice: ThemeChoice): void {
  try {
    localStorage.setItem(THEME_KEY, choice);
  } catch {
    /* Storage blocked: the theme still changes for this page view. */
  }
  const dark =
    choice === "dark" ||
    (choice === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}
