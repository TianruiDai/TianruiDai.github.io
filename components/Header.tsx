"use client";

import { useEffect, useState } from "react";
import { profile } from "@/data/profile";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useLanguage } from "@/components/Language";
import { BookMark, Engraving } from "./Engraving";

const sections = [
  ["about", "About", "pen"],
  ["experience", "Experience", "case"],
  ["publications", "Publications", "book"],
] as const;

export function Header() {
  const { language, changeLanguage } = useLanguage();
  const zh = language === "zh";
  const [current, setCurrent] = useState<string>("about");
  useEffect(() => {
    const stops = sections.map(([id]) => document.getElementById(id)).filter(Boolean);
    function followSection() {
      const seen = stops.filter((s) => s && s.getBoundingClientRect().top <= 135);
      setCurrent(seen.at(-1)?.id || "about");
    }
    followSection();
    window.addEventListener("scroll", followSection, { passive: true });
    window.addEventListener("resize", followSection);
    return () => {
      window.removeEventListener("scroll", followSection);
      window.removeEventListener("resize", followSection);
    };
  }, [language]);
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <a href="#top" className="site-logo" aria-label={profile.name}>
          <BookMark />
          <span>{profile.name}</span>
        </a>
        <nav className="site-nav" lang="en" aria-label="Main">
          {sections.map(([id, title, icon]) => (
            <a key={id} href={`/#${id}`} aria-current={current === id ? "location" : undefined}>
              <Engraving name={icon}/>{title}
            </a>
          ))}
          <a href="/keyboard/" title={zh ? "青轴打字机" : "Mechanical keyboard"}>
            <Engraving name="keys"/>Keyboard
          </a>
        </nav>
        <div className="preferences">
          <button type="button" className="language-toggle" lang={zh ? "en" : "zh-CN"}
            onClick={() => changeLanguage(zh ? "en" : "zh")}
            title={zh ? "Switch to English" : "切换到中文"}>
            {zh ? "EN" : "中文"}
          </button>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
