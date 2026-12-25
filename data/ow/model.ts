export const roles = ["tank", "damage", "support"] as const;
export type Role = typeof roles[number];
export const roleNames = {
  tank: ["重装", "Tank"], damage: ["输出", "Damage"], support: ["支援", "Support"],
};
export const guideName = "owlab";
export const root = "/overwatch-knowledge/";
export const patch = "https://overwatch.blizzard.com/en-us/news/patch-notes/live/2026/12/";
export const official = "https://overwatch.blizzard.com/en-us/heroes/";
export type Pair = [string, string];
export type Identity = { name: string; zh: string; slug: string; role: Role; tile: number };
export type Card = Identity & { focus: Pair; aliases: string; keywords: string };
export type Note = { slug: string; focus: Pair; tips: { cue: Pair; act: Pair; avoid: Pair }[];
  drill: Pair; review: Pair;
  video: {
    title: string; en?: string; url: string; author: string; watch: Pair; date?: string;
    bili?: { id: string; date: string; author: string; topic: Pair };
  };
};
export type Clip = { player: string; url: string; label: Pair; time: string; note: Pair };
export type Guide = Identity & Note & { change?: Pair; clips: Clip[] };
