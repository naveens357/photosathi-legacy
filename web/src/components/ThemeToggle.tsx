"use client";
/**
 * Theme switcher: light, dark, or follow the device (D-023).
 */
import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

import { applyThemeChoice, readThemeChoice, type ThemeChoice } from "@/lib/theme";

const OPTIONS: { value: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light theme", icon: Sun },
  { value: "dark", label: "Dark theme", icon: Moon },
  { value: "system", label: "Use device setting", icon: Monitor },
];

export function ThemeToggle() {
  const [choice, setChoice] = useState<ThemeChoice>("system");

  useEffect(() => {
    setChoice(readThemeChoice());
    // While on "system", follow the device if it switches (e.g. at sunset).
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const follow = () => readThemeChoice() === "system" && applyThemeChoice("system");
    media.addEventListener("change", follow);
    return () => media.removeEventListener("change", follow);
  }, []);

  return (
    <div
      role="radiogroup"
      aria-label="Colour theme"
      className="flex rounded-sm border border-line p-0.5"
    >
      {OPTIONS.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          role="radio"
          aria-checked={choice === value}
          aria-label={label}
          title={label}
          onClick={() => {
            setChoice(value);
            applyThemeChoice(value);
          }}
          className={`grid h-8 w-8 place-items-center rounded-[4px] ${
            choice === value ? "bg-brand-soft text-brand-text" : "text-muted hover:text-ink"
          }`}
        >
          <Icon className="h-4 w-4" aria-hidden />
        </button>
      ))}
    </div>
  );
}
