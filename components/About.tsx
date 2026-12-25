"use client";

import { biographies, profile } from "@/data/profile";
import { useLanguage } from "./Language";
import WireframeBall from "./WireframeBall";
import { Icon, SectionTitle } from "./Instruments";
import { Portrait } from "./Portrait";

export function About() {
  const { language } = useLanguage();
  const bio = biographies[language];
  const zh = language === "zh";
  return (
    <>
      <section id="about" aria-labelledby="name">
        <div className="hero wrap">
          <div className="identity">
            <p className="eyebrow" lang="en"><i aria-hidden="true"/>Researcher Profile</p>
            <h1 id="name">
              <span lang="en">{profile.name}</span>
              <span lang="zh-CN">{profile.nameZh}</span>
            </h1>
            <p className="role">{bio.role}</p>
            <p className="origin">{bio.origin}</p>
          </div>
          <Portrait zh={zh} />
          <div className="bio">
            <div className="bio-block">
              <h2><Icon name="job"/>{zh ? "求职方向" : "Open to work"}</h2>
              <p>{bio.jobs}</p>
            </div>
            <div className="bio-block">
              <h2><Icon name="research" />{zh ? "研究方向" : "Research interests"}</h2>
              <p>{bio.research}</p>
            </div>
            <div className="contact">
              <a href={`mailto:${profile.email}`} className="email">
                <Icon name="mail"/>{profile.email}
              </a>
              <a href="https://github.com/TianruiDai" target="_blank" rel="noopener noreferrer" className="github">
                GitHub<Icon name="external"/>
              </a>
            </div>
          </div>
        </div>
      </section>
      <WireframeBall />
      <div className="history wrap" id="experience">
        {(["career", "education"] as const).map((key) => (
          <section key={key} aria-labelledby={`${key}-title`}>
            <SectionTitle id={`${key}-title`} zh={zh} en={key === "career" ? "Experience" : "Education"}
              cn={key === "career" ? "工作经历" : "教育经历"} />
            <ul className="profile-list">
              {bio[key].map((item) => (
                <li key={item.period}>
                  <span className="entry-period">{item.period}</span>
                  <h3>{item.title}</h3>
                  <p className="entry-institution">{item.institution}</p>
                  <p className="entry-note">{item.note}</p>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
