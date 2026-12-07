"use client";

import { useLayoutEffect } from "react";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { resolveTheme, THEME_KEY, toggledChoice, type Theme } from "@/lib/theme";

function storedChoice(): string | null {
  try {
    return window.localStorage.getItem(THEME_KEY);
  } catch {
    return null;
  }
}

function apply(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
}

/**
 * Switches between light and dark; until it is used the app follows the system setting (F34).
 * Switching back to the system's mode clears the choice, and a choice made in another tab of
 * the app applies here too (decision 30).
 */
export function ThemeToggle() {
  // The inline script in the layout sets the mode before paint. This keeps following the
  // system while no choice is stored, follows the choice made in another tab, and re-applies
  // the class after React's dev remount.
  useLayoutEffect(() => {
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => apply(resolveTheme(storedChoice(), system.matches));
    // A null key means another tab cleared the whole storage.
    const synced = (event: StorageEvent) => {
      if (event.key === THEME_KEY || event.key === null) sync();
    };
    sync();
    system.addEventListener("change", sync);
    window.addEventListener("storage", synced);
    return () => {
      system.removeEventListener("change", sync);
      window.removeEventListener("storage", synced);
    };
  }, []);

  function toggle() {
    const shown: Theme = document.documentElement.classList.contains("dark") ? "dark" : "light";
    const choice = toggledChoice(shown, window.matchMedia("(prefers-color-scheme: dark)").matches);
    try {
      if (choice === null) window.localStorage.removeItem(THEME_KEY);
      else window.localStorage.setItem(THEME_KEY, choice);
    } catch {
      // Without local storage the choice lasts until the next page load.
    }
    apply(shown === "dark" ? "light" : "dark");
  }

  return (
    <Button variant="ghost" size="icon" aria-label="Switch between light and dark mode" onClick={toggle}>
      <Icon name="moon" className="dark:hidden" />
      <Icon name="sun" className="hidden dark:block" />
    </Button>
  );
}
