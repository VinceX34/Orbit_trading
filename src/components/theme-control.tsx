"use client";

import { useEffect, useId, useSyncExternalStore } from "react";
import { Icon, type IconName } from "@/components/orbit-icons";
import { applyTheme, currentTheme, themeKey, type ThemeChoice } from "@/lib/theme";

const choices: { id: ThemeChoice; label: string; icon: IconName }[] = [
  { id: "system", label: "System", icon: "system" },
  { id: "light", label: "Light", icon: "sun" },
  { id: "dark", label: "Dark", icon: "moon" },
];

function subscribe(onChange: () => void) {
  window.addEventListener(themeKey, onChange);
  return () => window.removeEventListener(themeKey, onChange);
}

function defaultTheme(): ThemeChoice {
  return "system";
}

export function ThemeSync() {
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const syncSystem = () => {
      if (currentTheme() === "system") applyTheme("system", false);
    };
    const syncStorage = (event: StorageEvent) => {
      if (event.key === themeKey || event.key === null) {
        applyTheme(event.newValue === "light" || event.newValue === "dark" ? event.newValue : "system", false);
      }
    };

    syncSystem();
    media.addEventListener("change", syncSystem);
    window.addEventListener("storage", syncStorage);
    return () => {
      media.removeEventListener("change", syncSystem);
      window.removeEventListener("storage", syncStorage);
    };
  }, []);

  return null;
}

export function ThemeControl({ compact = false }: { compact?: boolean }) {
  const name = useId();
  const theme = useSyncExternalStore(subscribe, currentTheme, defaultTheme);
  return (
    <fieldset className={`theme-control ${compact ? "theme-control-compact" : ""}`}>
      <legend className="sr-only">{compact ? "Quick color theme" : "Color theme"}</legend>
      {choices.map(({ id, label, icon }) => (
        <label key={id} title={compact ? label : undefined}>
          <input className="sr-only" type="radio" name={name} value={id} checked={theme === id} onChange={() => applyTheme(id)} />
          <span>
            <Icon name={icon} size={16} />
            <span className={compact ? "sr-only" : undefined}>{label}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
