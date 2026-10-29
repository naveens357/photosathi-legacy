"use client";
/**
 * One theme button (D-042): a sun while the site is light, a moon while it
 * is dark; pressing it switches to the other. Light is the default
 * (D-040), and the choice is remembered on this device.
 */
import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

import { applyThemeChoice } from "@/lib/theme";

export function ThemeToggle() {
  const [dark, setDark] = useState(false);

  // The theme script in <head> has already applied the saved theme.
  useEffect(() => {
    setDark(document.documentElement.dataset.theme === "dark");
  }, []);

  const Icon = dark ? Moon : Sun;
  const label = dark ? "Dark theme on. Switch to light" : "Light theme on. Switch to dark";
  return (
    <button
      type="button"
      onClick={() => {
        applyThemeChoice(dark ? "light" : "dark");
        setDark(!dark);
      }}
      aria-label={label}
      title={label}
      className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink hover:bg-sunken"
    >
      <Icon className="h-5 w-5" aria-hidden />
    </button>
  );
}
