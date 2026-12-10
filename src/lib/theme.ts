export type ThemeChoice = "light" | "dark" | "system";

export const themeKey = "orbit-theme";

export const themeBoot =
  `(function(){var c;try{c=localStorage.getItem("${themeKey}");}catch(e){}var d=c==="dark"||(c!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;r.dataset.theme=d?"dark":"light";r.dataset.themeChoice=c==="light"||c==="dark"?c:"system";})();`;

export function applyTheme(choice: ThemeChoice, persist = true) {
  if (persist) {
    try {
      localStorage.setItem(themeKey, choice);
    } catch {
      // The current page can still change theme when storage is unavailable.
    }
  }
  const dark = choice === "dark" || (choice === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.documentElement.dataset.themeChoice = choice;
  window.dispatchEvent(new Event(themeKey));
}

export function currentTheme(): ThemeChoice {
  const value = document.documentElement.dataset.themeChoice;
  if (value === "light" || value === "dark" || value === "system") return value;
  return "system";
}
