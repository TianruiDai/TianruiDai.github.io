import { Icon } from "@/components/Instruments";
import { official, patch, type Role, type Identity } from "@/data/ow/model";

export function RoleIcon({ role }: {role: Role | "all"}) {
  const paths = {
    all:"M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
    damage:"M3 9l2-5 2 5v8H3zm7-3 2-5 2 5v11h-4zm7 3 2-5 2 5v8h-4zM3 19h4v2H3zm7 0h4v2h-4zm7 0h4v2h-4z",
    support:"M8 2h8v6h6v8h-6v6H8v-6H2V8h6z",
    tank:"M12 1 22 5v6c0 6-6 10-10 12-4-2-10-6-10-12V5z",
  };
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d={paths[role]}/></svg>;
}

export function Face({hero: { role, tile }}: {hero: Identity}) {
  const rows = role === "damage" ? 6 : 4;
  return <span className="ow-face" aria-hidden="true" style={{
    backgroundImage: "url(/ow/" + role + ".webp)",
    backgroundSize: "400% " + (rows * 100) + "%",
    backgroundPosition: ((tile % 4) * 100 / 3) + "% " + (Math.floor(tile/4)*100/(rows-1)) + "%",
  }}/>;
}

export function Sources({zh}: {zh:boolean}) {
  return <footer className="ow-sources">
    <p>{zh ? "2026 年第 6 赛季 · 5v5 职责队列，更新至 12 月 23 日补充说明。参考教学视频简介、章节和复盘录像整理，技能数值以正式服为准。"
      : "2026 Season 6 · 5v5 Role Queue, through the Dec 23 addendum. Based on guide descriptions, chapters and VOD reviews. Use live notes for ability values."}</p>
    <p>{zh ? "个人整理，非官方网站。守望先锋及英雄图像归 Blizzard Entertainment 所有。"
      : "An unofficial field guide. Overwatch and hero artwork © Blizzard Entertainment."}</p>
    <div><a href={official} target="_blank" rel="noreferrer">{zh ? "官方英雄列表" : "Official roster"} <Icon name="external"/></a>
      <a href={patch} target="_blank" rel="noreferrer">{zh ? "正式服补丁" : "Live patch notes"} <Icon name="external"/></a></div>
  </footer>;
}
