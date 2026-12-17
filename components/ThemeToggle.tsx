"use client";

import { useLanguage } from "@/components/Language";

export function ThemeToggle() {
  const zh = useLanguage().language === "zh";

  function toggle() {
    const root = document.documentElement;
    const next = root.dataset.theme === "night" ? "day" : "night";
    root.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {
      // A blocked storage API should not prevent an in-page theme change.
    }
  }

  return (
    <button type="button" className="theme-toggle" onClick={toggle}>
      <span className="to-night">
        <span className="sr-only">{zh ? "切换到深色模式" : "Switch to dark mode"}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M21 14.5A8.5 8.5 0 1 1 9.5 3 7 7 0 0 0 21 14.5z" />
        </svg>
      </span>
      <span className="to-day">
        <span className="sr-only">{zh ? "切换到浅色模式" : "Switch to light mode"}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      </span>
    </button>
  );
}
