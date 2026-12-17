"use client";

import { profile } from "@/data/profile";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useLanguage } from "@/components/Language";

export function Header() {
  const { language, changeLanguage } = useLanguage();
  const zh = language === "zh";
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <a href="#top" className="site-logo" aria-label={profile.name}>
          <svg viewBox="0 0 36 36" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
            <path d="M18 2 33 11v15l-15 8L3 26V11Z" />
            <path d="m3 11 15 9 15-9M18 20v14M18 2 3 26h30Z" />
            <circle cx="18" cy="20" r="3.8" fill="var(--accent)" stroke="var(--background)" />
          </svg>
          <span>{profile.name}</span>
        </a>
        <nav className="site-nav" lang="en" aria-label="Main">
          <a href="/#about">About</a>
          <a href="/#experience">Experience</a>
          <a href="/#publications">Publications</a>
          <a href="/keyboard/" title={zh ? "青轴打字机" : "Mechanical keyboard"}>Keyboard</a>
        </nav>
        <div className="preferences">
          <button
            type="button"
            className="language-toggle"
            onClick={() => changeLanguage(zh ? "en" : "zh")}
            lang={zh ? "en" : "zh-CN"}
            title={zh ? "Switch to English" : "切换到中文"}
          >
            {zh ? "EN" : "中文"}
          </button>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
