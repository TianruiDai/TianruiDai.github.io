import roster from "./roster.json";
import tanks from "./tank.json";
import damage from "./damage.json";
import supports from "./support.json";
import { changes } from "./changes";
import { footage } from "./clips";
import { roles, type Guide, type Card, type Note, type Role } from "./model";

// Data stays on the build side. Ship the directory or a single guide to the browser.
const notes = [...tanks, ...damage, ...supports] as Note[];
const bySlug = new Map(notes.map(n => [n.slug, n]));
if (bySlug.size !== roster.length || notes.length !== roster.length) throw Error("Check the hero list");

export const guides: Guide[] = roster.map(({slug, name, zh, tile, role}) => {
  const note = bySlug.get(slug);
  if (!note || note.tips.length !== 3 || !roles.includes(role as Role) ||
      !/^https:\/\/www\.(bilibili\.com\/video\/BV|youtube\.com\/watch\?v=)/.test(note.video.url)) {
    throw Error("Invalid field guide for " + slug);
  }
  return { ...note, name, zh, tile, role: role as Role, change: changes[slug], clips: footage[slug] || [] };
});

export const cards: Card[] = guides.map(({slug, name, zh, tile, role, focus, tips}, i) => ({
  slug, name, zh, tile, role, focus, aliases: roster[i].aliases,
  keywords: tips.flatMap(t => t.cue).join(" "),
}));
