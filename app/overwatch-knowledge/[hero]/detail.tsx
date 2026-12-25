"use client";

import { Icon } from "@/components/Instruments";
import { useLanguage } from "@/components/Language";
import { guideName, root, official, patch, roleNames, type Card, type Guide } from "@/data/ow/model";
import { Face, RoleIcon, Sources } from "../common";
import { useFilters } from "../location";

function timecode(url: string) {
  const t = parseInt(new URL(url).searchParams.get("t") || "0", 10);
  if (!t) return "";
  return [Math.floor(t/3600), Math.floor(t/60)%60,t%60].slice(t>=3600 ? 0 : 1)
    .map(v => String(v).padStart(2,"0")).join(":");
}

export default function Detail({ hero: h, adjacent }: { hero: Guide; adjacent: Card[] }) {
  const zh = useLanguage().language === "zh";
  const lang = zh ? 0 : 1;
  const query = useFilters();
  const { video, clips } = h;
  const skills = zh ? "https://ow.blizzard.cn/heroes/"+(h.slug === "jetpack-cat"?"jetpackcat":h.slug)+"/" : official+h.slug+"/";
  const start = timecode(video.url);
  const local = video.bili;
  return <article data-role={h.role} className="ow-detail">
    <div className="ow-breadcrumb">
      <a href={root + query + "#" + h.slug}><Icon name="arrow"/> {guideName}</a>
      <span>/</span><a href={root+"?role="+h.role}>{roleNames[h.role][lang]}</a>
    </div>
    <header className="ow-profile">
      <div className="ow-mug"><Face hero={h}/></div>
      <div className="ow-name">
        <div className="ow-kicker"><RoleIcon role={h.role}/> {roleNames[h.role][lang]} <b>/</b> 5V5</div>
        <h1>{zh ? h.zh : h.name}{zh && h.zh!==h.name && <small>{h.name}</small>}</h1>
        <p>{h.focus[lang]}</p>
      </div>
      <div className="ow-change">
        <a href={patch} target="_blank" rel="noreferrer" className="ow-kicker">
          2026 S06 <b>/</b> {h.change ? (zh ? "版本提示" : "Patch notes") : (zh ? "通用改动" : "Global change")}<Icon name="external"/>
        </a>
        <p>{h.change?.[lang] || (zh ? "快速近战已取消击退。贴身补伤害后，拉开距离仍需走位或位移技能。" :
          "Quick Melee no longer knocks enemies back. Use movement or a mobility skill to separate after a melee hit.")}</p>
      </div>
    </header>
    <div className="ow-body">
      <section className="ow-tips">
        <h2>{zh ? "实战判断" : "Fight decisions"}{zh && <small>Decision guide</small>}</h2>
        {h.tips.map((tip,i) => <div className="ow-tip" key={i}>
          <span>0{i+1}</span>
          <div><h3>{tip.cue[lang]}</h3><p>{tip.act[lang]}</p>
            <p className="ow-avoid"><strong>{zh ? "变招" : "Adjust"}</strong>{tip.avoid[lang]}</p>
          </div>
        </div>)}
      </section>
      <aside className="ow-aside">
        <section className="ow-watch">
          <h2>{zh ? "教学视频" : "Video guide"}</h2>
          <a href={video.url} target="_blank" rel="noreferrer">
            <span className="ow-play" aria-hidden="true">▶</span>
            <span><small>{video.url.includes("bilibili") ? (zh ? "B 站" : "Bilibili") : "YouTube"} · {video.author}{video.date && " · "+video.date}{start && " / "+start}</small>
              {zh ? video.title : video.en || video.title}</span><Icon name="external"/>
          </a>
          <p>{video.watch[lang]}</p>
          {local && <a className="ow-zh-video" href={"https://www.bilibili.com/video/"+local.id+"/"} target="_blank" rel="noreferrer">
            <span className="ow-play" aria-hidden="true">▶</span>
            <span><small>{zh ? "B 站" : "Bilibili"} · {local.author} · {local.date}</small>
              {zh ? h.zh+" · " : ""}{local.topic[lang]}{!zh && " (中文)"}</span><Icon name="external"/>
          </a>}
          <div className="ow-links">
            <a href={skills} target="_blank" rel="noreferrer">{zh ? "官方技能演示" : "Official abilities"} <Icon name="external"/></a>
            {!!clips.length && <a href="#film">{zh ? "看录像片段" : "Watch VODs"} ↓</a>}
          </div>
        </section>
        <section className="ow-practice"><h2>{zh ? "下一局练习" : "Next game"}</h2>
          <p>{h.drill[lang]}</p>
          <h3>{zh ? "复盘时问自己" : "Review question"}</h3><p>{h.review[lang]}</p>
        </section>
      </aside>
    </div>
    {clips.length>0 && <section id="film" className="ow-film">
      <h2>{zh ? "录像复盘" : "Video review"}{zh && <small>Film room</small>}</h2>
      <p>{zh ? "点击时间点看原片。观察问题由本站整理，时间标记指向对局片段或教学章节。" : "Open a timecode to review the original play. Timecodes point to plays or teaching chapters. Review questions are our own."}</p>
      {clips.map(c => <a key={c.url} href={c.url} target="_blank" rel="noreferrer">
        <strong>▶ {c.time}</strong><span><small>{c.player}</small>{c.label[lang]}</span><p>{c.note[lang]}</p><Icon name="external"/>
      </a>)}
    </section>}
    <nav className="ow-step" aria-label={zh ? "同职责英雄" : "More heroes in this role"}>
      {adjacent.map((other,i) => <a key={other.slug} href={root+other.slug+"/"}>
        <Icon name="arrow"/><div><small>{i ? (zh?"下一位":"Next"):(zh?"上一位":"Previous")}</small>
        {zh ? other.zh : other.name}</div></a>)}
    </nav>
    <Sources zh={zh}/>
  </article>;
}
