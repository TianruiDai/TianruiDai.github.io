"use client";

import Image from "next/image";
import { biographies, profile } from "@/data/profile";
import { useLanguage } from "@/components/Language";
import WireframeBall from "@/components/WireframeBall";
import { Corners, Engraving, Flourish } from "./Engraving";

export function About() {
  const { language } = useLanguage();
  const bio = biographies[language];
  const zh = language === "zh";
  return (
    <section id="about" aria-labelledby="name">
      <div className="library">
        <div className="about-hero">
          <div className="about-intro">
            <Corners />
            <span className="bookmark" aria-hidden="true"><Engraving name="pen" /></span>
            <div className="identity">
              <div className="cameo">
                <Image
                  className="about-photo"
                  src={profile.photo}
                  alt={profile.name}
                  width={136}
                  height={160}
                  unoptimized
                  loading="eager"
                />
              </div>
              <div>
                <h1 id="name">
                  <span lang="en">{profile.name}</span>
                  <span lang="zh-CN">{profile.nameZh}</span>
                </h1>
                <p className="about-role">{bio.role}</p>
                <p className="about-origin">{bio.origin}</p>
              </div>
            </div>
            <div className="bio-block">
              <h2><Engraving name="case" />{zh ? "求职方向" : "Open to work"}</h2>
              <p>{bio.jobs}</p>
            </div>
            <div className="bio-block">
              <h2><Engraving name="compass" />{zh ? "研究方向" : "Research interests"}</h2>
              <p>{bio.research}</p>
            </div>
            <a className="about-email" href={`mailto:${profile.email}`}>
              <Engraving name="mail" />{profile.email}
            </a>
          </div>
          <div className="about-stack">
            <WireframeBall />
          </div>
        </div>
        <a className="next-chapter" href="#experience" aria-label={zh ? "查看工作和教育经历" : "View experience and education"}>
          <svg viewBox="0 0 32 32" aria-hidden="true" stroke="currentColor" fill="none" strokeWidth="1.5">
            <path d="M6 12L16 21L26 12M10 11L16 16L22 11" />
          </svg>
        </a>
      </div>
      <div className="history" id="experience">
        {(["career", "education"] as const).map((key) => (
          <section key={key} aria-labelledby={`${key}-title`}>
            <h2 className="section-title" id={`${key}-title`}>
              <Engraving name={key === "career" ? "case" : "cap"} />
              <span lang="en">{key === "career" ? "Experience" : "Education"}</span>
              {zh && <span lang="zh-CN">{key === "career" ? "工作经历" : "教育经历"}</span>}
            </h2>
            <ul className="profile-list">
              {bio[key].map((item) => (
                <li key={item.period}>
                  <div className="entry-header">
                    <h3>{item.title}</h3>
                    <span className="entry-period">{item.period}</span>
                  </div>
                  <p className="entry-institution">{item.institution}</p>
                  <p className="entry-note">{item.note}</p>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="chapter-end"><Flourish /></div>
    </section>
  );
}
