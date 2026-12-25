import type { Role, Identity } from "@/data/ow/model";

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
