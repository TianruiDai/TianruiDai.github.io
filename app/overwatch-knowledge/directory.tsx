"use client";

import { useLanguage } from "@/components/Language";
import { Icon } from "@/components/Instruments";
import { guideName, roles, roleNames, root, type Card } from "@/data/ow/model";
import { Face, RoleIcon } from "./common";
import { filter, useFilters } from "./location";

const options = ["all", ...roles] as const;
function clean(value: string) {
  return value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9\u3400-\u9fff]/g, "");
}

export default function Directory({ cards }: {cards: Card[]}) {
  const zh = useLanguage().language === "zh";
  const lang = zh ? 0 : 1;
  const query = useFilters();
  const params = new URLSearchParams(query);
  const role = options.find(k => k === params.get("role")) || "all";
  const term = params.get("q") || "";
  const words = term.split(/\s+/).map(clean).filter(Boolean);
  const matches = cards.filter(h => {
    const text = clean([h.name,h.zh,h.aliases,h.keywords,...h.focus].join(" "));
    return words.every(w => text.includes(w));
  });
  const count = (key: string) => matches.filter(h => key === "all" || h.role === key).length;
  return <>
    <header className="ow-banner">
      <div className="ow-intro">
        <div className="ow-kicker"><i/> OVERWATCH <b>/</b> 5V5</div>
        <h1 aria-label={guideName}>{guideName.slice(0, 2)}<span>{guideName.slice(2)}</span></h1>
        <p>{zh ? "守望先锋英雄手册" : "Overwatch hero guide"}</p>
      </div>
      <div className="ow-art" aria-hidden="true">
        <i/><span/><span/><span/>
      </div>
    </header>
    <div className="ow-controls">
      <div role="group" aria-label={zh ? "按职责筛选" : "Filter by role"} className="ow-filters">
        {options.map(key => <button type="button" key={key} aria-pressed={role === key} onClick={() => filter(key, term)}>
          <RoleIcon role={key} />{key === "all" ? (zh ? "全部" : "All") : roleNames[key][lang]}
          <small>{count(key)}</small>
        </button>)}
      </div>
      <label className="ow-search">
        <svg viewBox="0 0 24 24" className="icon" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg>
        <input type="search" maxLength={64} aria-label={zh ? "搜索英雄或技巧" : "Find a hero or tactic"}
          value={term} onChange={event => filter(role, event.target.value)}
          placeholder={zh ? "搜索英雄、昵称或技巧" : "Search heroes or tactics"} />
      </label>
    </div>
    <div aria-live="polite" className="sr-only">{count(role)} {zh ? "位英雄" : "heroes"}</div>
    {count(role) === 0 && <div className="ow-empty">
      <p>{zh ? "当前筛选下没有匹配的英雄。" : "No heroes match these filters."}</p>
      <button type="button" onClick={() => filter("all","")}>{zh ? "显示全部英雄" : "Show all heroes"}</button>
    </div>}
    {roles.map(key => {
      if (role !== "all" && role !== key || !count(key)) return null;
      return <section className="ow-group" key={key} data-role={key}>
        <div className="ow-section">
          <h2><RoleIcon role={key} />{roleNames[key][lang]}{zh && <small>{roleNames[key][1]}</small>}</h2>
        </div>
        <ul className="ow-cards">
          {matches.filter(h => h.role === key).map(h => <li key={h.slug} id={h.slug}>
            <a className="ow-card" href={root+h.slug+"/"+query}>
              <div className="ow-tile">
                <Face hero={h}/><Icon name="arrow"/>
                <div className="ow-title">
                  {zh && h.name !== h.zh && <small>{h.name}</small>}
                  <h3>{zh ? h.zh : h.name}</h3>
                </div>
              </div>
              <p>{h.focus[lang]}</p>
            </a>
          </li>)}
        </ul>
      </section>;
    })}
  </>;
}
