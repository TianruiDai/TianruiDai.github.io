"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { profile } from "@/data/profile";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useLanguage } from "@/components/Language";
import { Monogram, Icon } from "./Instruments";

const sections = [
  ["about", "About", "个人简介"],
  ["skills", "Skills", "技术栈"],
  ["experience", "Experience", "个人经历"],
  ["publications", "Publications", "代表论文"],
] as const;

export function Header() {
  const { language, changeLanguage } = useLanguage();
  const path = usePathname();
  const inSim = /^\/(duckwalk|physim)(\/|$)/.test(path);
  const zh = language === "zh";
  const [current, setCurrent] = useState<string>("about");
  useEffect(() => {
    if (inSim) return;
    const stops = sections.map(([id]) => document.getElementById(id));
    function followSection() {
      const seen = stops.filter((s) => s && s.getBoundingClientRect().top <= 132);
      setCurrent(seen.at(-1)?.id || "about");
    }
    followSection();
    window.addEventListener("scroll", followSection, { passive: true });
    window.addEventListener("resize", followSection);
    return () => {
      window.removeEventListener("scroll", followSection);
      window.removeEventListener("resize", followSection);
    };
  }, [language, inSim]);
  if (inSim) return null;
  return (
    <header className="site-header">
      <div className="site-header-inner wrap">
        <Link prefetch={false} href="/#top" className="site-logo" aria-label={profile.name}>
          <Monogram /><span>{profile.name}</span>
        </Link>
        <nav className="site-nav" aria-label={zh ? "主导航" : "Main"}>
          {sections.map(([id, title, cn], i) => (
            <a key={id} href={`/#${id}`} aria-current={!inSim && current === id ? "location" : undefined}>
              <span className="nav-name">{zh ? cn : title}</span>
              <span className="nav-short">{zh ? ["简介", "技术", "经历", "论文"][i] : ["About", "Skills", "Work", "Papers"][i]}</span>
            </a>
          ))}
          <Link prefetch={false} href="/duckwalk/" className="sim-nav">
            DuckWalk
          </Link>
          <a href="/lets-tank/" className="sim-nav" title={zh ? "雨燕号 · 3D 车内试玩" : "3D tank interior"}>
            <span className="nav-name">Let’s Tank</span>
            <span className="nav-short">{zh ? "坦克" : "Tank"}</span>
          </a>
          <a href="/keyboard/" title={zh ? "青轴键盘" : "Mechanical keyboard"}>
            <Icon name="keys"/>{zh ? "键盘" : "Keyboard"}<Icon name="external"/>
          </a>
        </nav>
        <div className="preferences">
          <button type="button" className="language-toggle" lang={zh ? "en" : "zh-CN"}
            onClick={() => changeLanguage(zh ? "en" : "zh")}
            title={zh ? "Switch to English" : "切换到中文"}>
            <Icon name="language" />{zh ? "EN" : "中文"}
          </button>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
