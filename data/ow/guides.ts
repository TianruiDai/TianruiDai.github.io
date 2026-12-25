import roster from "./roster.json";
import tanks from "./tank.json";
import damage from "./damage.json";
import supports from "./support.json";
import { roles, type Guide, type Card, type Note, type Role, type Pair } from "./model";

const notes = [...tanks, ...damage, ...supports] as Note[];
const bySlug = new Map(notes.map(n => [n.slug, n]));
if (bySlug.size !== roster.length || notes.length !== roster.length) throw Error("Check the hero list");

function bilingual(text: Pair) {
  return Array.isArray(text) && text.length === 2 && text.every(t => typeof t === "string" && t.trim());
}

export const guides: Guide[] = roster.map(({slug, name, zh, tile, role}) => {
  const note = bySlug.get(slug);
  if (!note || !roles.includes(role as Role) || note.tips.length !== 3 ||
      ![note.focus, note.basics, note.plan, note.ultimate].every(bilingual) ||
      !note.tips.every(t => [t.cue, t.act, t.avoid].every(bilingual))) {
    throw Error("Incomplete hero guide for " + slug);
  }
  return { ...note, name, zh, tile, role: role as Role };
});

export const cards: Card[] = guides.map(({slug, name, zh, tile, role, focus, tips}, i) => ({
  slug, name, zh, tile, role, focus, aliases: roster[i].aliases,
  keywords: tips.flatMap(t => t.cue).join(" "),
}));
