"use client";

import { Icon } from "@/components/Instruments";
import { useLanguage } from "@/components/Language";
import { guideName, root, roleNames, type Card, type Guide } from "@/data/ow/model";
import { Face, RoleIcon } from "../common";
import { useFilters } from "../location";

export default function Detail({ hero: h, adjacent }: { hero: Guide; adjacent: Card[] }) {
  const zh = useLanguage().language === "zh";
  const lang = zh ? 0 : 1;
  const query = useFilters();
  return <article data-role={h.role} className="ow-detail">
    <div className="ow-breadcrumb">
      <a href={root + query + "#" + h.slug}><Icon name="arrow"/> {guideName}</a>
      <span>/</span><a href={root+"?role="+h.role}>{roleNames[h.role][lang]}</a>
    </div>
    <div className="ow-spread">
      <header className="ow-profile">
        <div className="ow-mug"><Face hero={h}/></div>
        <div className="ow-name">
          <div className="ow-kicker"><RoleIcon role={h.role}/> {roleNames[h.role][lang]} <b>/</b> 5V5</div>
          <h1>{zh ? h.zh : h.name}{zh && h.zh!==h.name && <small>{h.name}</small>}</h1>
        </div>
      </header>
      <div className="ow-body">
        <section id="basics">
          <h2>{zh ? "基本功" : "Fundamentals"}</h2>
          <p>{h.basics[lang]}</p>
        </section>
        <section id="plan">
          <h2>{zh ? "基本玩法思路" : "Game plan"}</h2>
          <p>{h.plan[lang]}</p>
        </section>
        <section id="tips">
          <h2>{zh ? "小技巧" : "Practical tips"}</h2>
          {h.tips.map((tip,i) => <div className="ow-tip" key={i}>
            <h3>{tip.cue[lang]}</h3>
            <p>{tip.act[lang]}{zh ? "" : " "}{tip.avoid[lang]}</p>
          </div>)}
        </section>
        <section id="ultimate">
          <h2>{zh ? "大招时机" : "Ultimate timing"}</h2>
          <p>{h.ultimate[lang]}</p>
        </section>
      </div>
    </div>
    <nav className="ow-step" aria-label={zh ? "同职责英雄" : "More heroes in this role"}>
      {adjacent.map((other,i) => <a key={other.slug} href={root+other.slug+"/"}>
        <Icon name="arrow"/><div><small>{i ? (zh?"下一位":"Next"):(zh?"上一位":"Previous")}</small>
        {zh ? other.zh : other.name}</div></a>)}
    </nav>
  </article>;
}
