export const roles = ["tank", "damage", "support"] as const;
export type Role = typeof roles[number];
export const roleNames = {
  tank: ["重装", "Tank"], damage: ["输出", "Damage"], support: ["支援", "Support"],
};
export const guideName = "owlab";
export const root = "/overwatch-knowledge/";
export type Pair = [string, string];
export type Identity = { name: string; zh: string; slug: string; role: Role; tile: number };
export type Card = Identity & { focus: Pair; aliases: string; keywords: string };
export type Note = {
  slug: string;
  focus: Pair;
  basics: Pair;
  plan: Pair;
  tips: { cue: Pair; act: Pair; avoid: Pair }[];
  ultimate: Pair;
};
export type Guide = Identity & Note;
