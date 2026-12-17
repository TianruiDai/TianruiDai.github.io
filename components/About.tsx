"use client";

import Image from "next/image";
import { biographies, profile } from "@/data/profile";
import { useLanguage } from "@/components/Language";
import WireframeBall from "@/components/WireframeBall";

export function About() {
  const { language } = useLanguage();
  const bio = biographies[language];
  const zh = language === "zh";
  return (
    <section id="about" aria-labelledby="name">
      <div className="about-hero">
        <div className="about-intro">
          <div className="identity">
            <Image
              className="about-photo"
              src={profile.photo}
              alt={profile.name}
              width={136}
              height={148}
              unoptimized
              loading="eager"
            />
            <div>
              <h1 id="name">
                <span lang="en">{profile.name}</span>
                <span lang="zh-CN">{profile.nameZh}</span>
              </h1>
              <p className="about-role">{bio.role}</p>
              <p className="about-origin">{bio.origin}</p>
              <a className="about-email" href={`mailto:${profile.email}`}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="2" y="4.5" width="20" height="15" rx="2" />
                  <path d="m3 6 9 7 9-7" />
                </svg>
                {profile.email}
              </a>
            </div>
          </div>
          <div className="bio-block">
            <h2>{zh ? "求职方向" : "Open to work"}</h2>
            <p>{bio.jobs}</p>
          </div>
          <div className="bio-block">
            <h2>{zh ? "研究方向" : "Research interests"}</h2>
            <p>{bio.research}</p>
          </div>
        </div>
        <div className="about-stack">
          <WireframeBall />
        </div>
      </div>
      <div className="history" id="experience">
        {(["career", "education"] as const).map((key) => (
          <section key={key} aria-labelledby={`${key}-title`}>
            <h2 className="section-title" id={`${key}-title`}>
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
    </section>
  );
}
